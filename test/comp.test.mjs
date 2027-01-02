/**
 * bin/comp.mjs validation (no browser needed: invalid comps exit 1 before rendering).
 * Run: pnpm test (or node --test test/)
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { brandCss, checkPages, googleFontsUrl, parseType, staleRenders } from "../bin/lib/comp.mjs";

const HARNESS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const COMP = path.join(HARNESS, "bin/comp.mjs");

const brand = {
  name: "Fixture Co",
  logo: { primary: "assets/logo.svg" },
  colors: { primary: "#123456", primaryHover: "#0a2a44" },
  fonts: [
    { role: "heading", family: "Canela", substitute: "Fraunces", weights: [600] },
    { role: "body", family: "Graphik", substitute: "Inter", weights: [400, 700] },
  ],
  type: { h1: "60px/1.05 600" },
  radius: { control: "999px", card: "12px" },
  button: { case: "uppercase", weight: 700 },
};

const page = (name, body = "<h1>Real copy</h1>") =>
  `<!doctype html><html><head><meta name="comp:name" content="${name}"><meta name="comp:why" content="Because."><link rel="stylesheet" href="brand.css"></head><body>${body}</body></html>`;

const fixture = (pages = {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "comp-test-"));
  fs.mkdirSync(path.join(dir, "research/assets"), { recursive: true });
  fs.mkdirSync(path.join(dir, "comp"));
  fs.writeFileSync(path.join(dir, "research/brand.json"), JSON.stringify(brand));
  fs.writeFileSync(path.join(dir, "research/assets/logo.svg"), "<svg xmlns='http://www.w3.org/2000/svg'/>");
  for (const [f, html] of Object.entries(pages)) fs.writeFileSync(path.join(dir, "comp", f), html);
  return dir;
};

const comp = (dir, ...extra) =>
  spawnSync(process.execPath, [COMP, "--target", dir, ...extra], { encoding: "utf8" });

test("parseType reads size/line weight", () => {
  assert.deepEqual(parseType("48px/1.1 700"), { size: "48px", line: "1.1", weight: "700" });
  assert.deepEqual(parseType("16px"), { size: "16px", line: undefined, weight: undefined });
});

test("googleFontsUrl loads the substitutes with their weights", () => {
  assert.equal(
    googleFontsUrl(brand.fonts),
    "https://fonts.googleapis.com/css2?family=Fraunces:wght@600&family=Inter:wght@400;700&display=swap",
  );
  assert.equal(googleFontsUrl([{ role: "body", family: "Arial" }]), null);
});

test("brandCss maps brand.json to tokens", () => {
  const css = brandCss(brand);
  assert.match(css, /@import url\("https:\/\/fonts\.googleapis\.com/);
  assert.match(css, /--color-primary: #123456;/);
  assert.match(css, /--color-primary-hover: #0a2a44;/);
  assert.match(css, /--color-page: #ffffff;/, "missing colours fall back");
  assert.match(css, /--font-heading: Fraunces, Canela, system-ui, sans-serif;/);
  assert.match(css, /--h1-size: 60px;/);
  assert.match(css, /--radius-control: 999px;/);
  assert.match(css, /--button-case: uppercase;/);
  assert.match(css, /--logo: url\("\.\.\/research\/assets\/logo\.svg"\);/);
});

test("missing home page → exit 1", () => {
  const dir = fixture({ "trips.html": page("Trips") });
  const r = comp(dir);
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /comp\/home\.html is missing/);
});

test("home without a second page → exit 1", () => {
  const dir = fixture({ "home.html": page("Home") });
  const r = comp(dir);
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /needs a second page/);
});

test("leftover {{…}} → exit 1", () => {
  const dir = fixture({ "home.html": page("Home", "<h1>{{Hero headline}}</h1>"), "trips.html": page("Trips") });
  const r = comp(dir);
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /home\.html still has 1 placeholder/);
});

test("the untouched template is invalid", () => {
  const tpl = fs.readFileSync(path.join(HARNESS, "templates/comp/page.html"), "utf8");
  const dir = fixture({ "home.html": tpl, "trips.html": tpl });
  assert.equal(comp(dir).status, 1);
});

test("missing image and missing comp:why are reported", () => {
  const html = page("Home", '<img src="../research/assets/nope.jpg">').replace(/<meta name="comp:why"[^>]*>/, "");
  const { problems } = checkPages(fixture({ "home.html": html, "trips.html": page("Trips") }));
  assert.ok(problems.some((p) => p.includes("nope.jpg")), problems.join("\n"));
  assert.ok(problems.some((p) => p.includes("comp:why")), problems.join("\n"));
});

test("missing brand.json → exit 1", () => {
  const dir = fixture({ "home.html": page("Home"), "trips.html": page("Trips") });
  fs.rmSync(path.join(dir, "research/brand.json"));
  assert.equal(comp(dir).status, 1);
});

test("--check fails when PNGs are missing or older than their HTML", () => {
  const dir = fixture({ "home.html": page("Home"), "trips.html": page("Trips") });
  fs.writeFileSync(path.join(dir, "comp/brand.css"), brandCss(brand));
  const { pages } = checkPages(dir);
  assert.equal(staleRenders(dir, pages).length, 4);
  const past = new Date(Date.now() - 60_000);
  for (const p of ["home", "trips"]) for (const w of [1440, 390]) {
    const f = path.join(dir, `comp/${p}-${w}.png`);
    fs.writeFileSync(f, "png");
    fs.utimesSync(f, past, past);
  }
  fs.writeFileSync(path.join(dir, "comp/comp.json"), "{}");
  const stale = staleRenders(dir, pages);
  assert.equal(stale.length, 4);
  assert.match(stale[0], /older than/);
  const r = comp(dir, "--check");
  assert.equal(r.status, 1, r.stdout);
  const now = new Date(Date.now() + 60_000);
  for (const p of ["home", "trips"]) for (const w of [1440, 390]) fs.utimesSync(path.join(dir, `comp/${p}-${w}.png`), now, now);
  assert.equal(comp(dir, "--check").status, 0);
});
