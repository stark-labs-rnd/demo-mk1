#!/usr/bin/env node
/**
 * Copy the harness templates into a scaffolded ACES demo. The demo owns the
 * copies afterwards (delete test: the demo keeps working without the harness).
 *
 *   node bin/apply-templates.mjs --target <dir> [--port 3xxx] [--force]
 *
 * Never overwrites an existing file unless --force. Adds package scripts,
 * Playwright, .gitignore lines, and pins the dev/start port.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

import { args, HARNESS, ok, portFor, readState, slugify, warn } from "./lib/common.mjs";

const a = args();
const target = path.resolve(a.target || a._[0]);
if (!fs.existsSync(path.join(target, "aces.config.ts"))) throw new Error(`${target} is not an ACES project`);
const state = readState(target) ?? {};
const port = Number(a.port) || state.port || portFor(slugify(path.basename(target)));
const T = path.join(HARNESS, "templates");

/** Files copied into the demo (template path → demo path). Docs only if absent. */
const COPY = [
  ["scripts/demo", "scripts/demo"],
  ["demo", "demo"],
  ["src", "src"],
  ["public/demo", "public/demo"],
  ["qa", "qa"],
  ["FINDINGS.md", "FINDINGS.md"],
  ["DEMO.md", "DEMO.md"],
  ["PLAN.md", "PLAN.md"],
  ["brief.md", "brief.md"],
];

const copy = (from, to) => {
  const st = fs.statSync(from);
  if (st.isDirectory()) {
    for (const f of fs.readdirSync(from)) copy(path.join(from, f), path.join(to, f));
    return;
  }
  if (fs.existsSync(to) && !a.force) return;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  ok(path.relative(target, to));
};
for (const [from, to] of COPY) copy(path.join(T, from), path.join(target, to));

/* package.json: scripts + port */
const pkgFile = path.join(target, "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
pkg.scripts = {
  ...pkg.scripts,
  dev: `aces sync && next dev -p ${port}`,
  start: `next start -p ${port}`,
  "demo:models": "node --env-file=.env.local scripts/demo/setup-models.mjs",
  "demo:seed": "node --env-file=.env.local scripts/demo/seed-content.mjs",
  "demo:optimization": "node --env-file=.env.local scripts/demo/seed-optimization.mjs",
  "demo:views": "node --env-file=.env.local scripts/demo/setup-views.mjs",
  "demo:reset": "node --env-file=.env.local scripts/demo/reset.mjs",
  qa: "playwright test -c qa/playwright.config.ts",
};
fs.writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
ok(`package.json scripts (port ${port})`);

/* .gitignore */
const gi = path.join(target, ".gitignore");
const lines = ["qa/test-results/", "qa/playwright-report/", "research/screens/", ".harness-tmp/"];
const cur = fs.existsSync(gi) ? fs.readFileSync(gi, "utf8") : "";
const add = lines.filter((l) => !cur.includes(l));
if (add.length) fs.appendFileSync(gi, `\n# Demo MK I\n${add.join("\n")}\n`);

/* ESLint: never lint Playwright's output (its minified trace viewer is hundreds of errors; LifeLabs finding 6). */
const LINT_IGNORES = ["qa/playwright-report/**", "qa/test-results/**"];
const eslintFile = ["eslint.config.mjs", "eslint.config.js"].map((f) => path.join(target, f)).find((f) => fs.existsSync(f));
if (eslintFile) {
  let src = fs.readFileSync(eslintFile, "utf8");
  const missing = LINT_IGNORES.filter((g) => !src.includes(g));
  if (missing.length) {
    const quoted = missing.map((g) => JSON.stringify(g)).join(", ");
    const gi = src.match(/globalIgnores\(\[([\s\S]*?)\]\)/);
    if (gi) src = src.replace(gi[0], `globalIgnores([${gi[1].replace(/[\s,]*$/, "")}, ${quoted}])`);
    else if (/\n\]\);?\s*$/.test(src)) src = src.replace(/\n\]\);?\s*$/, `\n  { ignores: [${quoted}] },\n]);\n`);
    else src = null;
    if (src) {
      fs.writeFileSync(eslintFile, src);
      ok(`${path.basename(eslintFile)} ignores Playwright output`);
    } else warn(`Add ${LINT_IGNORES.join(" and ")} to the ESLint ignores by hand`);
  }
} else warn("No eslint.config.mjs found: add the Playwright output folders to the lint ignores by hand");

/* Playwright */
if (!pkg.devDependencies?.["@playwright/test"]) {
  const r = spawnSync("pnpm", ["add", "-D", "@playwright/test"], { cwd: target, stdio: "inherit" });
  if (r.status !== 0) warn("Could not add @playwright/test; add it before running the gate");
}
spawnSync("pnpm", ["exec", "playwright", "install", "chromium"], { cwd: target, stdio: "inherit" });
ok("Playwright ready");
