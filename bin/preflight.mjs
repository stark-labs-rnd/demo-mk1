#!/usr/bin/env node
/**
 * Preflight: what is present, what is missing, and whether the build can start.
 *
 *   node bin/preflight.mjs [--brief <file>] [--target <dir>] [--json]
 *
 * Inputs come from the flags, then HARNESS_BRIEF / HARNESS_TARGET_DIR and the CONTENTFUL_* env vars.
 * Prints a checklist (or JSON with --json) and exits 1 when a required input is missing,
 * so the intake skill knows exactly what to ask. Never prints secret values.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

import { args, cma, fail, manifest, ok, parseBrief, personalizationInstalled, step, warn } from "./lib/common.mjs";

const a = args();
const env = process.env;
const briefPath = a.brief || env.HARNESS_BRIEF;
const target = a.target || a._[0] || env.HARNESS_TARGET_DIR;

const brief = briefPath && fs.existsSync(briefPath) ? parseBrief(fs.readFileSync(briefPath, "utf8")) : {};
const result = {
  brief: briefPath ? (fs.existsSync(briefPath) ? path.resolve(briefPath) : `missing file: ${briefPath}`) : null,
  inputs: {
    brandName: brief.brandName ?? null,
    brandDomain: brief.brandDomain ?? null,
    overview: Boolean(brief.overview),
    customContentTypes: Boolean(brief.customContentTypes),
    optimization: brief.optimization ? "from brief" : "default playbook",
    deployment: brief.deployment ?? env.HARNESS_DEPLOY ?? "none",
    targetDir: target ? path.resolve(target) : null,
    spaceId: env.CONTENTFUL_SPACE_ID ?? null,
    environment: env.CONTENTFUL_ENVIRONMENT || "master",
    deliveryToken: env.CONTENTFUL_DELIVERY_TOKEN ? "set" : "will be minted",
    previewToken: env.CONTENTFUL_PREVIEW_TOKEN ? "set" : "will be minted",
    managementToken: env.CONTENTFUL_MANAGEMENT_TOKEN ? "set" : null,
  },
  checks: {},
  missing: [],
};

for (const [k, spec] of Object.entries(manifest.inputs)) {
  if (spec.required && !result.inputs[k]) result.missing.push(k);
}

const has = (cmd) => {
  try {
    execSync(`command -v ${cmd}`, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

const major = Number(process.versions.node.split(".")[0]);
result.checks.node = major >= 22 ? `ok (${process.versions.node})` : `needs >=22 (${process.versions.node})`;
for (const c of manifest.requires.commands.filter((x) => x !== "node")) result.checks[c] = has(c) ? "ok" : "missing";
for (const c of manifest.requires.optionalCommands) result.checks[c] = has(c) ? "ok" : "not installed (optional)";

const { package: pkg, version } = manifest.framework;
try {
  execSync(`npm view ${pkg}@${version} version`, { stdio: "pipe", timeout: 20000 });
  result.checks.framework = `ok (${pkg}@${version})`;
} catch {
  result.checks.framework = `cannot reach ${pkg}@${version} on npm`;
}

if (result.inputs.targetDir) {
  const t = result.inputs.targetDir;
  const exists = fs.existsSync(t);
  const resumable = exists && fs.existsSync(path.join(t, ".harness.json"));
  const empty = !exists || fs.readdirSync(t).filter((f) => !f.startsWith(".")).length === 0;
  result.checks.target = resumable ? "existing demo (resume)" : empty ? "ok (new)" : "not empty and not a harness demo";
}

const token = env.CONTENTFUL_MANAGEMENT_TOKEN;
if (token && result.inputs.spaceId) {
  try {
    const space = await cma(token, "GET", `/spaces/${result.inputs.spaceId}`);
    result.checks.space = `ok (${space.name})`;
    await cma(token, "GET", `/spaces/${result.inputs.spaceId}/environments/${result.inputs.environment}`);
    result.checks.environment = "ok";
    result.checks.personalizationApp = (await personalizationInstalled(token, result.inputs.spaceId, result.inputs.environment))
      ? "installed"
      : "NOT installed (install Contentful Personalization on the space)";
  } catch (e) {
    result.checks.space = `error: ${e.message}`;
  }
}

const blocking = [
  ...result.missing.map((m) => `input: ${m}`),
  ...Object.entries(result.checks)
    .filter(([k, v]) => !String(v).startsWith("ok") && !String(v).includes("optional") && !["target", "personalizationApp"].includes(k) && !String(v).includes("resume"))
    .map(([k, v]) => `${k}: ${v}`),
];
if (result.checks.target === "not empty and not a harness demo") blocking.push("target: not empty and not a harness demo");
if (String(result.checks.personalizationApp).startsWith("NOT")) blocking.push("personalizationApp: not installed");
result.ready = blocking.length === 0;
result.blocking = blocking;

if (a.json) {
  console.log(JSON.stringify(result, null, 2));
} else {
  step(`Demo MK I preflight (${manifest.name}@${manifest.version} → ${pkg}@${version})`);
  for (const [k, v] of Object.entries(result.inputs)) (v || !manifest.inputs[k]?.required ? ok : fail)(`${k}: ${v === false ? "none" : v ?? "missing"}`);
  step("Checks");
  for (const [k, v] of Object.entries(result.checks)) (String(v).startsWith("ok") || v === "installed" || String(v).includes("resume") ? ok : warn)(`${k}: ${v}`);
  step(result.ready ? "Ready" : "Blocked");
  for (const b of blocking) fail(b);
}
process.exit(result.ready ? 0 : 1);
