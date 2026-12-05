#!/usr/bin/env node
/**
 * Preflight: what is present, what is missing, and whether the build can start.
 *
 *   node bin/preflight.mjs [--brief <file>] [--target <dir>] [--json]
 *
 * Inputs come from the flags, then HARNESS_BRIEF / HARNESS_TARGET_DIR and the CONTENTFUL_* env vars.
 * No CONTENTFUL_SPACE_ID means the environment phase creates one, which needs an organization.
 * Prints a checklist (or JSON with --json) and exits 1 when a required input is missing,
 * so the intake skill knows exactly what to ask. Never prints secret values.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

import { args, cma, DEFAULT_PROJECT, demoName, fail, manifest, ok, parseBrief, personalizationInstalled, spaceContents, step, warn } from "./lib/common.mjs";

const a = args();
const env = process.env;
const briefPath = a.brief || env.HARNESS_BRIEF;
const readStateSafe = (dir) => {
  try {
    return dir ? JSON.parse(fs.readFileSync(path.join(dir, ".harness.json"), "utf8")) : null;
  } catch {
    return null;
  }
};

const brief0 = briefPath && fs.existsSync(briefPath) ? parseBrief(fs.readFileSync(briefPath, "utf8")) : {};
const brandArg = a.brand || brief0.brandName;
const projectArg = a.project || brief0.project || env.HARNESS_PROJECT || DEFAULT_PROJECT;
const slug = brandArg ? demoName(brandArg, projectArg) : null;
const target = a.target || a._[0] || env.HARNESS_TARGET_DIR || (slug ? `./${slug}` : undefined);

const brief = brief0;
const result = {
  brief: briefPath ? (fs.existsSync(briefPath) ? path.resolve(briefPath) : `missing file: ${briefPath}`) : null,
  inputs: {
    brandName: brandArg ?? null,
    brandDomain: brief.brandDomain ?? null,
    project: projectArg,
    demoName: slug ?? "(needs the brand)",
    overview: Boolean(brief.overview),
    customContentTypes: Boolean(brief.customContentTypes),
    optimization: brief.optimization ? "from brief" : "default playbook",
    deployment: brief.deployment ?? env.HARNESS_DEPLOY ?? "none",
    targetDir: target ? path.resolve(target) : null,
    spaceId: env.CONTENTFUL_SPACE_ID ?? "will be created",
    organizationId: env.CONTENTFUL_ORGANIZATION_ID ?? (env.CONTENTFUL_SPACE_ID ? "from the space" : null),
    environment: env.CONTENTFUL_ENVIRONMENT || "master",
    dataBucket: env.HARNESS_DATA_BUCKET || "development",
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
  const other = resumable && slug && readStateSafe(t)?.slug && readStateSafe(t).slug !== slug ? readStateSafe(t).slug : null;
  result.checks.target = other
    ? `belongs to the demo "${other}"`
    : resumable
      ? "existing demo (resume)"
      : empty
        ? "ok (new)"
        : "not empty and not a harness demo";
}

const token = env.CONTENTFUL_MANAGEMENT_TOKEN;
if (token && !env.CONTENTFUL_SPACE_ID && !result.inputs.organizationId) {
  // A new space needs an organization: fine when the token sees exactly one.
  try {
    const orgs = (await cma(token, "GET", "/organizations?limit=100")).items;
    if (orgs.length === 1) result.inputs.organizationId = `${orgs[0].sys.id} (only one)`;
    else {
      result.missing.push("organizationId");
      result.organizations = orgs.map((o) => ({ id: o.sys.id, name: o.name }));
    }
  } catch (e) {
    result.checks.organizations = `error: ${e.message}`;
  }
}
if (token && env.CONTENTFUL_SPACE_ID) {
  try {
    const space = await cma(token, "GET", `/spaces/${result.inputs.spaceId}`);
    result.checks.space = `ok (${space.name})`;
    await cma(token, "GET", `/spaces/${result.inputs.spaceId}/environments/${result.inputs.environment}`);
    result.checks.environment = "ok";
    result.checks.personalizationApp = (await personalizationInstalled(token, result.inputs.spaceId, result.inputs.environment))
      ? "installed"
      : "will be installed (environment phase)";
    const own = readStateSafe(result.inputs.targetDir)?.space === env.CONTENTFUL_SPACE_ID;
    if (!own) {
      const c = await spaceContents(token, env.CONTENTFUL_SPACE_ID, result.inputs.environment);
      result.checks.spaceEmpty = c.empty
        ? "ok (empty)"
        : `has ${c.contentTypes} content types, ${c.entries} entries, ${c.assets} assets: the harness won't build into it (unset CONTENTFUL_SPACE_ID to create ${slug ?? "a new space"})`;
    }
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
if (result.checks.target === "not empty and not a harness demo" || String(result.checks.target).startsWith("belongs")) blocking.push(`target: ${result.checks.target}`);
result.ready = blocking.length === 0;
result.blocking = blocking;

if (a.json) {
  console.log(JSON.stringify(result, null, 2));
} else {
  step(`Demo MK I preflight (${manifest.name}@${manifest.version} → ${pkg}@${version})`);
  for (const [k, v] of Object.entries(result.inputs)) (result.missing.includes(k) ? fail : ok)(`${k}: ${v === false ? "none" : v ?? "missing"}`);
  step("Checks");
  for (const [k, v] of Object.entries(result.checks)) (String(v).startsWith("ok") || v === "installed" || String(v).includes("resume") || String(v).startsWith("will be") ? ok : warn)(`${k}: ${v}`);
  step(result.ready ? "Ready" : "Blocked");
  for (const b of blocking) fail(b);
}
process.exit(result.ready ? 0 : 1);
