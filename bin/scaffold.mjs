#!/usr/bin/env node
/**
 * Scaffold phase: API keys → create-aces-app@<pin> → harness templates.
 *
 *   node bin/scaffold.mjs --target <dir> --brand "<Brand>" [--components Hero,Banner,Lockup] [--site-url <url>]
 *
 * Needs CONTENTFUL_MANAGEMENT_TOKEN. The demo name, space, environment and API key come only from
 * <target>/.harness.json (written by the environment phase), so ACES's models never land in a
 * space the harness didn't create or check empty. Delivery/Preview tokens are taken from CONTENTFUL_DELIVERY_TOKEN /
 * CONTENTFUL_PREVIEW_TOKEN, or read from that API key ("<slug> (Demo MK I)", created if missing). Tokens travel only through the
 * child process environment (never argv, never stdout).
 *
 * The target may already hold the intake/research/plan files (brief.md,
 * research/, PLAN.md): ACES is scaffolded next to it and moved in.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

import { args, cma, DEFAULT_PROJECT, demoName, fail, HARNESS, manifest, ok, portFor, readState, step, writeState } from "./lib/common.mjs";

const a = args();
const target = path.resolve(a.target || a._[0] || process.env.HARNESS_TARGET_DIR || "");
const state = readState(target) ?? {};
const brand = a.brand || state.brand;
if (!a.target && !a._[0] && !process.env.HARNESS_TARGET_DIR) throw new Error("--target is required");
if (!brand) throw new Error("--brand is required");

// Only the space the environment phase recorded (created, or checked empty): never one from the environment.
const space = state.space;
const environment = state.environment || "master";
const token = process.env.CONTENTFUL_MANAGEMENT_TOKEN;
if (!token) throw new Error("CONTENTFUL_MANAGEMENT_TOKEN must be set");
if (!space) throw new Error("No space in .harness.json: run the environment phase (bin/environment.mjs) first");

const slug = state.slug || demoName(brand, a.project || state.project || DEFAULT_PROJECT);
const port = Number(a.port) || portFor(slug);
const { package: pkg, version, template, skin, optimizationComponents } = manifest.framework;
const components = a.components || optimizationComponents.join(",");

if (fs.existsSync(path.join(target, "aces.config.ts"))) {
  ok(`ACES already scaffolded in ${target}; applying templates only`);
} else {
  /* ---------------------------------------------------------- API keys */
  step("Contentful API keys");
  let delivery = process.env.CONTENTFUL_DELIVERY_TOKEN;
  let preview = process.env.CONTENTFUL_PREVIEW_TOKEN;
  if (!delivery || !preview) {
    const name = `${slug} (Demo MK I)`;
    const keys = await cma(token, "GET", `/spaces/${space}/api_keys?limit=100`);
    let key = keys.items.find((k) => k.sys.id === state.apiKeyId) ?? keys.items.find((k) => k.name === name);
    if (!key) {
      key = await cma(token, "POST", `/spaces/${space}/api_keys`, {
        name,
        description: "Created by the Demo MK I harness for the demo site.",
        environments: [{ sys: { type: "Link", linkType: "Environment", id: environment } }],
      });
      ok(`Created API key "${name}"`);
    } else {
      const envs = key.environments.map((e) => e.sys.id);
      if (!envs.includes(environment)) {
        key = await cma(token, "PUT", `/spaces/${space}/api_keys/${key.sys.id}`, {
          name: key.name,
          description: key.description,
          environments: [...key.environments, { sys: { type: "Link", linkType: "Environment", id: environment } }],
        }, { "X-Contentful-Version": String(key.sys.version) });
      }
      ok(`Using API key "${name}"`);
    }
    delivery ||= key.accessToken;
    if (!preview) {
      const previewKey = await cma(token, "GET", `/spaces/${space}/preview_api_keys/${key.preview_api_key.sys.id}`);
      preview = previewKey.accessToken;
    }
  } else ok("Using the Delivery/Preview tokens from the environment");

  /* ---------------------------------------------------- create-aces-app */
  step(`${pkg}@${version} (${template}, skin ${skin}, Optimization: ${components})`);
  fs.mkdirSync(target, { recursive: true });
  const staging = `${target}.aces-tmp`;
  fs.rmSync(staging, { recursive: true, force: true });
  const flags = [
    "-y",
    `${pkg}@${version}`,
    staging,
    "--yes",
    "--template", template,
    "--skin", skin,
    "--pm", "pnpm",
    "--app-id", slug,
    "--no-demo-content",
    "--space", space,
    "--environment", environment,
    ...(manifest.framework.optimization ? ["--optimization", "--optimization-components", components] : ["--no-optimization"]),
    ...(a["site-url"] ? ["--site-url", a["site-url"]] : []),
  ];
  const run = spawnSync("npx", flags, {
    stdio: "inherit",
    env: {
      ...process.env,
      CONTENTFUL_DELIVERY_TOKEN: delivery,
      CONTENTFUL_PREVIEW_TOKEN: preview,
      CONTENTFUL_MANAGEMENT_TOKEN: token,
    },
  });
  if (run.status !== 0) {
    fail("create-aces-app failed; the staging folder is kept for inspection");
    process.exit(run.status ?? 1);
  }

  // Move the scaffold into the target next to brief.md / research/ / PLAN.md.
  for (const f of fs.readdirSync(staging)) {
    const dest = path.join(target, f);
    if (fs.existsSync(dest)) {
      fail(`${f} exists in both the target and the scaffold; resolve and re-run`);
      process.exit(1);
    }
    fs.renameSync(path.join(staging, f), dest);
  }
  fs.rmdirSync(staging);
  ok(`Scaffolded into ${target}`);
}

/* ----------------------------------------------------------- templates */
step("Harness templates");
const apply = spawnSync(process.execPath, [path.join(HARNESS, "bin/apply-templates.mjs"), "--target", target, "--port", String(port)], {
  stdio: "inherit",
});
if (apply.status !== 0) process.exit(apply.status ?? 1);

writeState(target, {
  harness: `${manifest.name}@${manifest.version}`,
  framework: `aces@${version}`,
  brand,
  slug,
  port,
  space,
  environment,
});
ok(`.harness.json: ${slug}, port ${port}`);
console.log(`\nNext: cd ${target} && pnpm dev   (http://localhost:${port})`);
