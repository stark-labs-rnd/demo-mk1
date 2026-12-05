#!/usr/bin/env node
/**
 * QA gate for a demo. Runs the checks in order, then writes qa/report.md.
 *
 *   node bin/gate.mjs --target <dir> [--skip build] [--only playwright]
 *
 *   1. typecheck   pnpm typecheck
 *   2. lint        pnpm lint
 *   3. sync        pnpm exec aces sync --check
 *   4. build       pnpm build
 *   5. doctor      pnpm exec aces doctor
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

const passed = results.every((r) => r.passed);
const report = [
  `# QA gate: ${passed ? "PASSED" : "FAILED"}`,
  "",
  `${new Date().toISOString()} · ${state.harness} · ${state.framework} · port ${port}`,
  "",
  "| Check | Result | Time |",
  "|---|---|---|",
  ...results.map((r) => `| ${r.key} | ${r.passed ? "pass" : "**FAIL**"} | ${r.seconds}s |`),
  "",
  ...results.filter((r) => !r.passed).flatMap((r) => [`## ${r.key}`, "", "```", r.tail, "```", ""]),
  "## Brand review",
  "",
  "_Filled in by the qa agent from qa/test-results/ screenshots vs research/._",
  "",
].join("\n");
fs.mkdirSync(path.join(target, "qa"), { recursive: true });
fs.writeFileSync(path.join(target, "qa/report.md"), report);
step(passed ? "Gate PASSED" : "Gate FAILED");
console.log(`  qa/report.md`);
process.exit(passed ? 0 : 1);
