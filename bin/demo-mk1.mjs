#!/usr/bin/env node
/**
 * demo-mk1: the Demo MK I command line. Starting a demo works the same from here and from an agent:
 * `new` collects the inputs, runs preflight, writes <target>/brief.md and .harness.json, then hands the
 * build to Claude Code with the `new-demo` skill. An agent that was asked in chat runs `new --no-agent`
 * and carries on in its own session.
 *
 *   demo-mk1 new --brand "CubeSmart" [--project portal] [--domain https://…] [--brief note.md] [--target dir]
 *                [--org <id>] [--space <empty space id>] [--deploy none] [--unattended] [--allow-create-space]
 *                [--no-agent] [--json] [--permission-mode <mode>] [--dry-run: print the Claude Code command]
 *   demo-mk1 resume [--target dir] [--unattended]   continue a build from its first unfinished phase
 *   demo-mk1 status [--target dir]                  phases and the demo's space
 *   demo-mk1 deploy [--target dir] [--git] [--vercel --approve-public] [--owner o] [--scope team]
 *                                                   GitHub and/or Vercel (after the QA gate), two Live Previews
 *   demo-mk1 preflight | env | scaffold | gate …    the phase scripts (same flags as bin/<script>.mjs)
 *   demo-mk1 reset [--target dir]                   reset the demo's content and visitor state
 *
 * Inputs come from the flags, then the brief (--brief or HARNESS_BRIEF), then the environment. In a terminal
 * it asks for what's missing; otherwise (an agent, CI) it exits 2 with `needs`. Tokens are never asked for:
 * set CONTENTFUL_MANAGEMENT_TOKEN in the environment.
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { spawnSync } from "node:child_process";

import { args, cma, DEFAULT_PROJECT, demoName, fail, HARNESS, manifest, ok, parseBrief, readState, step, warn, writeState } from "./lib/common.mjs";

const [cmd = "help", ...rest] = process.argv.slice(2);
const a = args(rest);
const env = process.env;
const script = (name) => path.join(HARNESS, "bin", `${name}.mjs`);
const run = (name, argv, extraEnv = {}) =>
  spawnSync(process.execPath, [script(name), ...argv], { stdio: "inherit", env: { ...env, ...extraEnv } }).status ?? 1;

const tty = process.stdin.isTTY && process.stdout.isTTY && !a.json && !a.unattended;
let rl;
const ask = async (q, def) => {
  rl ??= readline.createInterface({ input: process.stdin, output: process.stdout });
  const v = (await rl.question(`  ? ${q}${def ? ` (${def})` : ""}: `)).trim();
  return v || def;
};

/** Hand the build to Claude Code with the new-demo skill. */
const launchAgent = (target, prompt, unattended) => {
  const r = spawnSync("claude", ["--version"], { stdio: "ignore" });
  if (r.status !== 0) {
    fail("Claude Code (`claude`) isn't installed. Install it, or run the phases yourself (see HARNESS.md).");
    return 1;
  }
  const allowed = [
    ...manifest.requires.commands.map((c) => `Bash(${c} *)`),
    "Read", "Edit", "Write", "Glob", "Grep", "WebFetch", "WebSearch", "Agent",
  ];
  const flags = ["--plugin-dir", HARNESS, "--add-dir", target];
  if (unattended) flags.push("-p", "--permission-mode", a["permission-mode"] || "acceptEdits", "--allowedTools", allowed.join(","));
  else if (a["permission-mode"]) flags.push("--permission-mode", a["permission-mode"]);
  // `--` ends the options: --allowedTools and --add-dir take several values and would read the prompt as one more.
  const args = [...flags, "--", prompt];
  if (a["dry-run"]) {
    console.log(JSON.stringify({ cwd: target, command: ["claude", ...args], env: { HARNESS_TARGET_DIR: target, HARNESS_UNATTENDED: unattended ? "1" : undefined, HARNESS_ALLOW_SPACE_CREATE: env.HARNESS_ALLOW_SPACE_CREATE } }, null, 2));
    return 0;
  }
  step(`Starting Claude Code (${unattended ? "unattended" : "attended"}) in ${target}`);
  return (
    spawnSync("claude", args, {
      cwd: target,
      stdio: "inherit",
      env: { ...env, HARNESS_TARGET_DIR: target, ...(unattended ? { HARNESS_UNATTENDED: "1" } : {}) },
    }).status ?? 1
  );
};

/** "https://www.cubesmart.com/" → "Cubesmart": only a default the user confirms in a terminal. */
const guessBrand = (url) => {
  try {
    const label = new URL(url).hostname.replace(/^www\./, "").split(".")[0];
    return label.charAt(0).toUpperCase() + label.slice(1);
  } catch {
    return undefined;
  }
};

const resolveTarget = () => path.resolve(a.target || a._[0] || env.HARNESS_TARGET_DIR || ".");

/* ===================================================================== new */
const cmdNew = async () => {
  const unattended = Boolean(a.unattended || env.HARNESS_UNATTENDED === "1");
  const briefPath = a.brief || env.HARNESS_BRIEF;
  if (briefPath && !fs.existsSync(briefPath)) return out(2, { needs: [`brief not found: ${briefPath}`] });
  const brief = briefPath ? parseBrief(fs.readFileSync(briefPath, "utf8")) : {};

  let brand = a.brand || brief.brandName;
  let domain = a.domain || brief.brandDomain;
  let project = a.project || brief.project || env.HARNESS_PROJECT;
  if (tty) {
    step("New demo (Demo MK I)");
    domain ||= await ask("Brand website");
    brand ||= await ask("Brand", guessBrand(domain));
    project ||= await ask("Project (marketing-site, portal, product-app…)", DEFAULT_PROJECT);
  }
  project ||= DEFAULT_PROJECT;
  const needs = [];
  if (!brand) needs.push("brand (--brand or a brief with `# <Brand>`)");
  if (!domain) needs.push("brand domain (--domain or the first URL in the brief)");
  if (!env.CONTENTFUL_MANAGEMENT_TOKEN) needs.push("CONTENTFUL_MANAGEMENT_TOKEN in the environment (never pasted into a prompt)");
  if (needs.length) return out(2, { needs });

  const slug = demoName(brand, project);
  let target = a.target || env.HARNESS_TARGET_DIR;
  if (!target && tty) target = await ask("Build it in", `./${slug}`);
  target = path.resolve(target || `./${slug}`);

  // A new space needs an organization when the token sees several.
  let org = a.org || env.CONTENTFUL_ORGANIZATION_ID;
  const space = a.space || env.CONTENTFUL_SPACE_ID;
  if (!space && !org) {
    const orgs = (await cma(env.CONTENTFUL_MANAGEMENT_TOKEN, "GET", "/organizations?limit=100")).items;
    if (orgs.length === 1) org = orgs[0].sys.id;
    else if (tty) {
      orgs.forEach((o, i) => console.log(`    ${i + 1}. ${o.name} (${o.sys.id})`));
      const pick = await ask("Organization for the new space (number)");
      org = orgs[Number(pick) - 1]?.sys.id;
    }
    if (!org) return out(2, { needs: ["organization for the new space (--org or CONTENTFUL_ORGANIZATION_ID)"], organizations: orgs.map((o) => ({ id: o.sys.id, name: o.name })) });
  }
  rl?.close();

  // Preflight with exactly these inputs.
  const runEnv = {
    HARNESS_PROJECT: project,
    HARNESS_TARGET_DIR: target,
    ...(briefPath ? { HARNESS_BRIEF: path.resolve(briefPath) } : {}),
    ...(org ? { CONTENTFUL_ORGANIZATION_ID: org } : {}),
    ...(space ? { CONTENTFUL_SPACE_ID: space } : {}),
    ...(a.deploy ? { HARNESS_DEPLOY: a.deploy } : {}),
  };
  const pre = spawnSync(process.execPath, [script("preflight"), "--brand", brand, "--project", project, "--target", target, "--json"], {
    env: { ...env, ...runEnv },
    encoding: "utf8",
  });
  const report = JSON.parse(pre.stdout || "{}");
  const blocking = (report.blocking ?? []).filter((b) => !/^input: brand(Name|Domain)$/.test(b)); // supplied by flags here
  if (blocking.length) return out(2, { needs: blocking });

  // The demo's starting state: brief.md and .harness.json (no secrets, no space: the environment phase records it).
  fs.mkdirSync(target, { recursive: true });
  const existing = readState(target);
  if (existing?.slug && existing.slug !== slug) return out(2, { needs: [`${target} belongs to the demo "${existing.slug}"`] });
  const briefOut = path.join(target, "brief.md");
  if (!fs.existsSync(briefOut)) {
    // The given brief verbatim, or a minimal one in the same format (the intake phase fills it in).
    let text = briefPath
      ? fs.readFileSync(briefPath, "utf8")
      : `# ${brand}\n\n*Use this for Demo*\n\n${domain}\n\n## Project\n- ${project}\n\n## Overview\n\n## Custom Content Types\n\n## Personalization/Optimization\n\n## Deployment\n- ${a.deploy || env.HARNESS_DEPLOY || "none"}\n`;
    if (!/^#\s+/m.test(text)) text = `# ${brand}\n\n${text}`;
    if (!/^##\s+project/im.test(text)) text = text.replace(/\n## /, `\n## Project\n- ${project}\n\n## `);
    if (!text.includes(domain)) text = text.replace(/^(# .+\n)/, `$1\n${domain}\n`);
    fs.writeFileSync(briefOut, text);
  }
  // Deployment comes from the same parser preflight uses, reading the brief the demo actually has (a re-run
  // without --brief keeps the brief.md already in the folder, so its Deployment line still counts).
  const kept = parseBrief(fs.readFileSync(briefOut, "utf8"));
  writeState(target, {
    harness: `${manifest.name}@${manifest.version}`,
    framework: `aces@${manifest.framework.version}`,
    brand,
    project,
    slug,
    domain,
    environment: env.CONTENTFUL_ENVIRONMENT || "master",
    deploy: a.deploy || brief.deployment || kept.deployment || env.HARNESS_DEPLOY || "none",
    deployExposure: "public", // Vercel deploys are always public
    ...(org ? { organization: org } : {}),
    attended: !unattended,
    phases: { ...(existing?.phases ?? {}) },
  });

  const summary = { ready: true, slug, target, brief: briefOut, organization: org ?? null, givenSpace: space ?? null };
  if (a["no-agent"] || (a.json && !a["dry-run"])) return out(0, summary);

  ok(`${slug}: ${briefOut}`);
  const prompt = [
    `Start a new Demo MK I build with the new-demo skill.`,
    `Brand: ${brand}. Project: ${project}. Demo: ${slug}. Target: ${target}. Brief: ${briefOut}.`,
    org ? `Organization for the new space: ${org}.` : "",
    space ? `Use the given space ${space} only if it's empty.` : "",
    unattended
      ? `This run is unattended (HARNESS_UNATTENDED=1)${env.HARNESS_ALLOW_SPACE_CREATE === "1" || a["allow-create-space"] ? " and may create the space (HARNESS_ALLOW_SPACE_CREATE=1)" : ""}.`
      : "",
  ].filter(Boolean).join(" ");
  if (a["allow-create-space"]) env.HARNESS_ALLOW_SPACE_CREATE = "1";
  return launchAgent(target, prompt, unattended);
};

const out = (code, obj) => {
  if (a.json || !tty) console.log(JSON.stringify(obj, null, 2));
  else if (obj.needs?.length) for (const n of obj.needs) fail(n);
  else for (const [k, v] of Object.entries(obj)) if (v !== null && v !== true) ok(`${k}: ${v}`);
  rl?.close();
  return code;
};

/* ================================================================== others */
const cmdResume = () => {
  const target = resolveTarget();
  const s = readState(target);
  if (!s) return out(2, { needs: [`${target} isn't a Demo MK I demo (no .harness.json)`] });
  const unattended = Boolean(a.unattended || env.HARNESS_UNATTENDED === "1");
  return launchAgent(target, `Resume the Demo MK I build of ${s.slug} in ${target} with the new-demo skill.`, unattended);
};

const cmdStatus = () => {
  const target = resolveTarget();
  const s = readState(target);
  if (!s) return out(2, { needs: [`${target} isn't a Demo MK I demo (no .harness.json)`] });
  if (a.json) return console.log(JSON.stringify(s, null, 2)), 0;
  step(`${s.slug ?? s.brand} (${s.harness} → ${s.framework})`);
  ok(`space ${s.space ?? "not yet"} / ${s.environment ?? "master"} · data bucket ${s.dataBucket ?? "–"} · port ${s.port ?? "–"}`);
  for (const p of manifest.phases) (s.phases?.[p] === "done" ? ok : warn)(`${p}: ${s.phases?.[p] ?? "todo"}`);
  return 0;
};

const cmdReset = () => {
  const target = resolveTarget();
  const r = path.join(target, "scripts/demo/reset.mjs");
  if (!fs.existsSync(r)) return out(2, { needs: [`${r} not found (scaffold the demo first)`] });
  const envFile = path.join(target, ".env.local");
  return spawnSync(process.execPath, [...(fs.existsSync(envFile) ? [`--env-file=${envFile}`] : []), r, ...rest.filter((x) => !x.startsWith("--target") && x !== a.target)], {
    cwd: target,
    stdio: "inherit",
  }).status ?? 1;
};

const help = () => {
  console.log(`Demo MK I (${manifest.name}@${manifest.version} → ${manifest.framework.package}@${manifest.framework.version})

  demo-mk1 new --brand "<Brand>" [--project ${DEFAULT_PROJECT}] [--domain <url>] [--brief <note.md>] [--target <dir>]
               [--org <id>] [--space <empty id>] [--unattended] [--allow-create-space] [--no-agent] [--json]
  demo-mk1 resume [--target <dir>] [--unattended]
  demo-mk1 status [--target <dir>]
  demo-mk1 deploy [--git] [--vercel --approve-public] [--owner <o>] [--scope <team>]   (Vercel is always public)
  demo-mk1 preflight | env | scaffold | gate [flags]
  demo-mk1 reset [--target <dir>]

A demo is named <brand>-<project>. Set CONTENTFUL_MANAGEMENT_TOKEN in the environment first.`);
  return 0;
};

const scripts = { preflight: "preflight", env: "environment", environment: "environment", scaffold: "scaffold", gate: "gate", deploy: "deploy" };
const code = scripts[cmd]
  ? run(scripts[cmd], rest)
  : { new: cmdNew, resume: cmdResume, status: cmdStatus, reset: cmdReset, help, "--help": help, "-h": help }[cmd]?.() ??
    (fail(`unknown command: ${cmd}`), help(), 1);
process.exitCode = await code;
