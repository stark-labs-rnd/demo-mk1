#!/usr/bin/env node
/**
 * QA gate for a demo. Runs the checks in order, then writes qa/report.md.
 *
 *   node bin/gate.mjs --target <dir> [--skip build] [--only playwright]
 *   (--only merges its checks into the existing qa/report.md and keeps the Brand review)
 *
 *   0. rsc         "use client" only where interaction needs it (files the demo added)
 *      structure   src/app holds route files only (rules/implementation.md)
 *
 *   1. typecheck   pnpm typecheck
 *   2. lint        pnpm lint
 *   3. sync        pnpm exec aces sync --check
 *   4. build       pnpm build
 *   5. doctor      pnpm exec aces doctor (fails when the Experience API can't serve the environment)
 *   6. playwright  next start on the demo's port → pnpm qa (smoke, preview, optimization, mobile)
 *
 * Exits 1 if any check fails. Screenshots land in qa/test-results/ for the qa agent.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

import { args, fail, ok, readState, step } from "./lib/common.mjs";

const a = args();
const target = path.resolve(a.target || a._[0] || ".");
const state = readState(target);
if (!state) throw new Error(`${target} has no .harness.json (not a harness demo)`);
const port = state.port;
const skip = new Set(String(a.skip ?? "").split(",").filter(Boolean));
const only = a.only ? new Set(String(a.only).split(",")) : null;
const want = (k) => !skip.has(k) && (!only || only.has(k));

const results = [];
const run = (key, cmd, argv) => {
  if (!want(key)) return;
  step(`${key}: ${cmd} ${argv.join(" ")}`);
  const t = Date.now();
  const r = spawnSync(cmd, argv, { cwd: target, encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0" } });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  const passed = r.status === 0;
  results.push({ key, passed, seconds: Math.round((Date.now() - t) / 1000), tail: out.trim().split("\n").slice(-25).join("\n") });
  (passed ? ok : fail)(`${key} ${passed ? "passed" : "FAILED"}`);
  if (!passed) console.log(out.trim().split("\n").slice(-40).join("\n"));
};

/**
 * RSC first: a "use client" file the demo added must need the client (hooks, event handlers, window/document).
 * Content components render on the server; only interaction gets a small client island. Files from the
 * create-aces-app scaffold (the repo's first commit) belong to the framework and are only counted.
 * Mark a deliberate exception with a comment: `// client: <reason>`.
 */
const clientCheck = () => {
  if (!want("rsc")) return;
  step("rsc: \"use client\" only where interaction needs it");
  const t = Date.now();
  const first = spawnSync("git", ["rev-list", "--max-parents=0", "HEAD"], { cwd: target, encoding: "utf8" }).stdout.trim().split("\n")[0];
  const scaffold = new Set(
    first ? spawnSync("git", ["ls-tree", "-r", "--name-only", first], { cwd: target, encoding: "utf8" }).stdout.split("\n") : [],
  );
  const NEEDS_CLIENT = /\buse[A-Z]\w*\(|\bon[A-Z]\w*=\{|\bwindow\.|\bdocument\.|\blocalStorage\b|\bnavigator\./;
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(path.join(target, dir), { withFileTypes: true })) {
      const rel = path.join(dir, e.name);
      if (e.isDirectory()) walk(rel);
      else if (/\.tsx?$/.test(e.name)) files.push(rel);
    }
  };
  walk("src");
  const offenders = [];
  let framework = 0;
  for (const rel of files) {
    const text = fs.readFileSync(path.join(target, rel), "utf8");
    if (!/^\s*["']use client["']/.test(text)) continue;
    if (scaffold.has(rel)) {
      framework++;
      continue;
    }
    if (NEEDS_CLIENT.test(text) || /\/\/ client: /.test(text) || /(^|\/)(client|preview|ui-client)\.tsx?$/.test(rel)) continue;
    offenders.push(rel);
  }
  const passed = offenders.length === 0;
  const tail = passed
    ? `No unnecessary client components (${framework} framework file(s) from the scaffold not checked).`
    : `"use client" without hooks, handlers or browser APIs (make them server components, or mark // client: <reason>; a cf ui.tsx from \`aces component add\` starts with "use client": remove it):\n${offenders.map((o) => `  ${o}`).join("\n")}`;
  results.push({ key: "rsc", passed, seconds: Math.round((Date.now() - t) / 1000), tail });
  (passed ? ok : fail)(`rsc ${passed ? "passed" : "FAILED"}`);
  if (!passed) console.log(tail);
};

clientCheck();

/** Structure: src/app holds route files only; components and views live in src/libs (rules/implementation.md). */
const structureCheck = () => {
  if (!want("structure")) return;
  step("structure: src/app holds route files only");
  const t = Date.now();
  const first = spawnSync("git", ["rev-list", "--max-parents=0", "HEAD"], { cwd: target, encoding: "utf8" }).stdout.trim().split("\n")[0];
  const scaffold = new Set(first ? spawnSync("git", ["ls-tree", "-r", "--name-only", first], { cwd: target, encoding: "utf8" }).stdout.split("\n") : []);
  const ROUTE_FILE = /^(page|layout|route|not-found|error|global-error|loading|template|default|services|preview|robots|sitemap|manifest|icon|apple-icon|opengraph-image|twitter-image)\.(tsx?|png|svg|ico|jpg)$|\.css$/;
  const offenders = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(path.join(target, dir), { withFileTypes: true })) {
      const rel = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name.startsWith("_") && !scaffold.has(rel)) offenders.push(`${rel}/ (private folder: move its components to src/libs)`);
        walk(rel);
      } else if (!scaffold.has(rel) && !ROUTE_FILE.test(e.name)) offenders.push(rel);
    }
  };
  walk("src/app");
  const passed = offenders.length === 0;
  const tail = passed ? "src/app holds route files only." : `Not route files (move to src/libs/features or src/libs/cf):\n${offenders.map((o) => `  ${o}`).join("\n")}`;
  results.push({ key: "structure", passed, seconds: Math.round((Date.now() - t) / 1000), tail });
  (passed ? ok : fail)(`structure ${passed ? "passed" : "FAILED"}`);
  if (!passed) console.log(tail);
};

structureCheck();
run("typecheck", "pnpm", ["typecheck"]);
run("lint", "pnpm", ["lint"]);
run("sync", "pnpm", ["exec", "aces", "sync", "--check"]);
run("build", "pnpm", ["build"]);
run("doctor", "pnpm", ["exec", "aces", "doctor"]);

if (want("playwright")) {
  step(`playwright: next start on :${port}`);
  const server = spawn("pnpm", ["exec", "next", "start", "-p", String(port)], { cwd: target, stdio: "ignore", detached: true });
  const base = `http://localhost:${port}`;
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    up = await fetch(base, { redirect: "manual" }).then(() => true, () => false);
  }
  if (!up) {
    results.push({ key: "playwright", passed: false, seconds: 60, tail: "server did not start (did the build pass?)" });
    fail("server did not start");
  } else {
    run("playwright", "pnpm", ["qa"]);
  }
  try {
    process.kill(-server.pid);
  } catch {}
}

/**
 * --only re-runs some checks: merge them into the existing report instead of replacing it, so the other checks'
 * rows, their failure details and the qa agent's Brand review survive (LifeLabs finding 11). A full run starts a
 * fresh report; the qa agent writes the Brand review after it.
 */
const reportFile = path.join(target, "qa/report.md");
const previous = only && fs.existsSync(reportFile) ? fs.readFileSync(reportFile, "utf8") : null;
const sectionsOf = (md) => {
  const out = new Map();
  const parts = md.split(/^## /m).slice(1);
  for (const p of parts) out.set(p.slice(0, p.indexOf("\n")).trim(), `## ${p.replace(/\s+$/, "")}\n`);
  return out;
};
const rows = new Map();
let brand = ["## Brand review", "", "_Filled in by the qa agent from qa/test-results/ screenshots vs research/._", ""].join("\n");
const details = new Map();
if (previous) {
  for (const m of previous.matchAll(/^\| (\S+) \| (pass|\*\*FAIL\*\*) \| (\d+)s \|$/gm))
    rows.set(m[1], { key: m[1], passed: m[2] === "pass", seconds: Number(m[3]), kept: true });
  const secs = sectionsOf(previous);
  if (secs.has("Brand review")) brand = secs.get("Brand review");
  for (const [k, v] of secs) if (k !== "Brand review" && rows.has(k) && !rows.get(k).passed) details.set(k, v);
}
for (const r of results) {
  rows.set(r.key, r);
  details.delete(r.key);
  if (!r.passed) details.set(r.key, [`## ${r.key}`, "", "```", r.tail, "```", ""].join("\n"));
}
const all = [...rows.values()];
const passed = all.every((r) => r.passed);
const rerun = previous ? ` · re-ran ${results.map((r) => r.key).join(", ") || "nothing"} (--only); other rows are from the last run` : "";
const report = [
  `# QA gate: ${passed ? "PASSED" : "FAILED"}`,
  "",
  `${new Date().toISOString()} · ${state.harness} · ${state.framework} · port ${port}${rerun}`,
  "",
  "| Check | Result | Time |",
  "|---|---|---|",
  ...all.map((r) => `| ${r.key} | ${r.passed ? "pass" : "**FAIL**"} | ${r.seconds}s |`),
  "",
  ...[...details.values()].map((d) => d.replace(/\s+$/, "") + "\n"),
  brand.replace(/\s+$/, ""),
  "",
].join("\n");
fs.mkdirSync(path.join(target, "qa"), { recursive: true });
fs.writeFileSync(reportFile, report);
step(passed ? "Gate PASSED" : "Gate FAILED");
console.log(`  qa/report.md`);
process.exit(passed ? 0 : 1);
