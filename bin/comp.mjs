#!/usr/bin/env node
/**
 * The plan's comp: high-level page comps (layout, hierarchy, brand, copy) submitted with PLAN.md for approval.
 *
 *   node bin/comp.mjs --target <dir>           write comp/brand.css, check the pages, render PNGs, write comp.json
 *   node bin/comp.mjs --target <dir> --check   check only (the Plan exit check): pages valid, PNGs newer than HTML
 *
 *   1. comp/brand.css from research/brand.json: colors, fonts (+ Google Fonts for the substitutes), type, radius
 *   2. comp/home.html plus at least one other page, no {{…}} left, every local image present
 *   3. each page → comp/<page>-1440.png and comp/<page>-390.png (full page), with Playwright's CLI at the
 *      version pinned in harness.json → comp.playwright; falls back to headless Chrome (CHROME=<path> overrides)
 *   4. comp/comp.json: the pages, why each was chosen, and the files
 *
 * Exit codes: 0 ok, 1 invalid (nothing rendered), 2 render failed. No network calls except fonts (and npx
 * fetching the pinned Playwright the first time).
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

import { args, fail, manifest, ok, step, warn } from "./lib/common.mjs";
import { brandCss, checkPages, COMP_DIR, HEIGHTS, pngFor, staleRenders, WIDTHS } from "./lib/comp.mjs";

const a = args();
const demo = path.resolve(a.target || a._[0] || ".");
const compDir = path.join(demo, COMP_DIR);
const PW = manifest.comp?.playwright ?? "latest";

const invalid = (problems) => {
  for (const p of problems) fail(p);
  console.log(`\n${problems.length} problem(s). Fix the comp and re-run.`);
  process.exit(1);
};

/* ------------------------------------------------------------ brand.css */
step("comp/brand.css from research/brand.json");
const brandFile = path.join(demo, "research/brand.json");
let brand;
try {
  brand = JSON.parse(fs.readFileSync(brandFile, "utf8"));
} catch (e) {
  invalid([`research/brand.json ${fs.existsSync(brandFile) ? `doesn't parse (${e.message})` : "is missing (run the research phase)"}`]);
}
const css = brandCss(brand);
const cssFile = path.join(compDir, "brand.css");
if (a.check) {
  if (!fs.existsSync(cssFile)) invalid(["comp/brand.css is missing (run bin/comp.mjs without --check)"]);
  else if (fs.readFileSync(cssFile, "utf8") !== css) warn("comp/brand.css is out of date with brand.json: re-run bin/comp.mjs");
  else ok("comp/brand.css matches brand.json");
} else {
  fs.mkdirSync(compDir, { recursive: true });
  if (!fs.existsSync(cssFile) || fs.readFileSync(cssFile, "utf8") !== css) fs.writeFileSync(cssFile, css);
  ok("comp/brand.css written");
}

/* --------------------------------------------------------------- pages */
step("comp pages");
const { pages, problems } = checkPages(demo);
if (problems.length) invalid(problems);
for (const p of pages) ok(`${p.html}: ${p.name}`);

if (a.check) {
  step("renders");
  const stale = staleRenders(demo, pages);
  if (stale.length) invalid(stale);
  if (!fs.existsSync(path.join(compDir, "comp.json"))) invalid(["comp/comp.json is missing (run bin/comp.mjs)"]);
  ok(`${pages.length * 2} PNGs up to date`);
  process.exit(0);
}

/* -------------------------------------------------------------- render */
const run = (cmd, argv, timeout = 180_000) => {
  const r = spawnSync(cmd, argv, { cwd: demo, encoding: "utf8", timeout, env: { ...process.env, FORCE_COLOR: "0" } });
  return { ok: r.status === 0, out: `${r.stdout ?? ""}${r.stderr ?? ""}${r.error ? r.error.message : ""}` };
};

const playwright = (url, out, key) =>
  run("npx", [
    "-y", `playwright@${PW}`, "screenshot",
    "--browser", "chromium",
    `--viewport-size=${WIDTHS[key]},${HEIGHTS[key]}`,
    "--full-page",
    "--wait-for-timeout=1200",
    url, out,
  ]);

const chromePath = () => {
  const candidates = [
    process.env.CHROME,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    ...["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"].map(
      (c) => spawnSync("sh", ["-c", `command -v ${c}`], { encoding: "utf8" }).stdout?.trim(),
    ),
  ];
  return candidates.find((c) => c && fs.existsSync(c));
};

/* Headless Chrome can't take a full-page shot: it captures a tall fixed window instead (COMP_FALLBACK_HEIGHT). */
const chrome = (bin) => (url, out, key) =>
  run(bin, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check",
    `--window-size=${WIDTHS[key]},${process.env.COMP_FALLBACK_HEIGHT || (key === "mobile" ? 6000 : 3600)}`,
    "--virtual-time-budget=4000",
    `--screenshot=${out}`,
    url,
  ], 90_000);

const pickRenderer = () => {
  if (process.env.COMP_RENDERER !== "chrome") {
    const probe = run("npx", ["-y", `playwright@${PW}`, "--version"]);
    if (probe.ok) return { name: `playwright@${PW}`, shot: playwright };
    warn(`Playwright ${PW} isn't available (${probe.out.trim().split("\n").pop()})`);
  }
  const bin = chromePath();
  return bin ? { name: `chrome (${path.basename(bin)}, fallback)`, shot: chrome(bin) } : null;
};

step("render");
let renderer = pickRenderer();
if (!renderer) {
  fail("No renderer: Playwright can't run and no Chrome was found (set CHROME=<path>)");
  process.exit(2);
}
ok(`renderer: ${renderer.name}`);

let installed = false;
const shoot = (page, key) => {
  const url = pathToFileURL(path.join(demo, page.html)).href;
  const out = path.join(demo, pngFor(page.page, key));
  let r = renderer.shot(url, out, key);
  if (!r.ok && renderer.shot === playwright && !installed && /install|Executable doesn't exist/i.test(r.out)) {
    warn("Chromium isn't installed for Playwright: npx playwright install chromium");
    installed = true;
    if (run("npx", ["-y", `playwright@${PW}`, "install", "chromium"], 600_000).ok) r = renderer.shot(url, out, key);
  }
  if (!r.ok && renderer.shot === playwright) {
    const bin = chromePath();
    if (bin) {
      warn(`Playwright failed (${r.out.trim().split("\n").pop()}); falling back to headless Chrome`);
      renderer = { name: `chrome (${path.basename(bin)}, fallback)`, shot: chrome(bin) };
      r = renderer.shot(url, out, key);
    }
  }
  return r.ok && fs.existsSync(out) ? null : `${pngFor(page.page, key)}: ${r.out.trim().split("\n").slice(-3).join(" ")}`;
};

const errors = [];
for (const p of pages) {
  for (const key of Object.keys(WIDTHS)) {
    const err = shoot(p, key);
    if (err) errors.push(err), fail(err);
    else ok(pngFor(p.page, key));
  }
}
if (errors.length) {
  console.log(`\n${errors.length} render(s) failed.`);
  process.exit(2);
}

/* ----------------------------------------------------------- comp.json */
const comp = {
  harness: `${manifest.name}@${manifest.version}`,
  brand: brand.name ?? null,
  renderedAt: new Date().toISOString(),
  renderer: renderer.name,
  brandCss: `${COMP_DIR}/brand.css`,
  pages: pages.map((p) => ({
    page: p.page,
    name: p.name,
    why: p.why,
    html: p.html,
    images: Object.fromEntries(Object.keys(WIDTHS).map((k) => [k, pngFor(p.page, k)])),
  })),
};
fs.writeFileSync(path.join(compDir, "comp.json"), `${JSON.stringify(comp, null, 2)}\n`);
ok("comp/comp.json written");
console.log(`\nComp ready: ${pages.map((p) => p.page).join(", ")} (${pages.length * 2} PNGs in comp/).`);
