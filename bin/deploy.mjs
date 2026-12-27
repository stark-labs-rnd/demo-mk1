#!/usr/bin/env node
/**
 * Deploy phase: push the demo to GitHub and/or deploy it on Vercel.
 *
 *   node bin/deploy.mjs --target <dir> [--git] [--vercel --approve-public] [--owner <github owner>]
 *                       [--visibility private|public] [--scope <vercel team>] [--no-previews] [--connect-git] [--json]
 *   node bin/deploy.mjs --help
 *
 * Credentials come from the workspace, never from the prompt: `gh` / `vercel` CLI logins, or GH_TOKEN and
 * VERCEL_TOKEN in the environment. Tokens are only ever passed through the environment and stdin.
 *
 * Rules:
 *   - Only after the QA gate passed (qa/report.md "QA gate: PASSED", no failing brand review) and with a clean tree.
 *   - Never pushes .env.local or any value from it (scans tracked files first).
 *   - GitHub: creates <owner>/<slug> (private by default) or pushes to the demo's own `origin`. Refuses an
 *     existing repo of that name that isn't this demo's origin. Attended runs need an explicit --owner
 *     (or HARNESS_GIT_OWNER); unattended runs fall back to the signed-in gh user.
 *   - Vercel: creates project <slug> in the scope, or reuses the one linked in .vercel/. Refuses an existing
 *     project of that name it didn't link. Attended runs need an explicit --scope (or VERCEL_SCOPE). Sets the
 *     site's env vars from .env.local, except the management token (the site never needs it at runtime);
 *     NEXT_PUBLIC_* values are added as type config (the CLI refuses credential-looking ones otherwise), and a
 *     missing required var stops the deploy. Deploys to production.
 *   - Exposure: Vercel deploys are always PUBLIC (Vercel Authentication off; checked with an unauthenticated
 *     request). So --vercel needs --approve-public: an attended yes, or HARNESS_ALLOW_PUBLIC_DEPLOY=1 unattended.
 *   - Live Preview: "ACES Live Preview" stays on local dev; a second preview environment "Production (Vercel)"
 *     gets the same URLs on the production domain (re-synced each deploy). --no-previews skips it.
 * Writes the result to .harness.json → deploy. Exit codes: 0 done · 1 error · 2 needs input/approval.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

import { args, cma, fail, ok, readEnvFile, readState, step, warn, writeState } from "./lib/common.mjs";

const USAGE = `Usage: node bin/deploy.mjs --target <dir> [--git] [--vercel --approve-public] [--owner <github owner>]
                            [--visibility private|public] [--scope <vercel team>] [--no-previews] [--connect-git] [--json]

  --git             push to GitHub: <owner>/<slug>, private unless --visibility public
  --vercel          deploy to Vercel (implies --git). Always public, so it needs --approve-public
  --owner           GitHub user or org (required when attended; or HARNESS_GIT_OWNER)
  --scope           Vercel team (required when attended; or VERCEL_SCOPE)
  --no-previews     skip the "Production (Vercel)" Live Preview environment
  --connect-git     connect the Vercel project to the GitHub repo (pushes deploy)
  --json            machine-readable result

Runs only after the QA gate passed, with a clean tree. Exit codes: 0 done · 1 error · 2 needs input/approval.`;
const KNOWN = new Set(["target", "git", "vercel", "approve-public", "owner", "visibility", "scope", "no-previews", "previews", "connect-git", "json", "help", "h"]);

const a = args();
// Help and typos never deploy: print usage and stop before touching anything.
if (a.help || a.h) {
  console.log(USAGE);
  process.exit(0);
}
const unknown = Object.keys(a).filter((k) => k !== "_" && !KNOWN.has(k));
if (unknown.length) {
  console.error(`Unknown flag${unknown.length > 1 ? "s" : ""}: ${unknown.map((k) => `--${k}`).join(", ")}\n\n${USAGE}`);
  process.exit(2);
}
const attended = process.env.HARNESS_UNATTENDED !== "1";
const target = path.resolve(a.target || a._[0] || process.env.HARNESS_TARGET_DIR || ".");
const state = readState(target);
const quiet = Boolean(a.json);
const say = (fn) => (m) => quiet || fn(m);
const [OK, WARN, STEP] = [say(ok), say(warn), say(step)];
const result = { target, git: null, vercel: null, needs: [] };
const finish = (code, extra = {}) => {
  Object.assign(result, extra);
  if (quiet) console.log(JSON.stringify(result, null, 2));
  else for (const n of result.needs) fail(n);
  process.exit(code);
};

if (!state?.slug) finish(2, { needs: [`${target} isn't a Demo MK I demo (no slug in .harness.json)`] });
const slug = state.slug;
const mode = String(state.deploy ?? "none");
const doGit = Boolean(a.git || a.vercel || /git|github|vercel/.test(mode));
const doVercel = Boolean(a.vercel || /vercel/.test(mode));
if (!doGit && !doVercel) finish(2, { needs: ["nothing to deploy: pass --git and/or --vercel (or set the brief's Deployment)"] });
const deployMode = doVercel ? "git+vercel" : "git";

// Decisions a person makes, checked before anything is changed or pushed.
const gitOwner = a.owner || process.env.HARNESS_GIT_OWNER;
const vercelScope = a.scope || process.env.VERCEL_SCOPE || process.env.VERCEL_ORG_ID;
const asks = [];
if (doGit && attended && !gitOwner) asks.push("GitHub owner: pass --owner <user or org> (or HARNESS_GIT_OWNER) after asking the user");
if (doVercel && attended && !vercelScope) asks.push("Vercel team: pass --scope <team> (or VERCEL_SCOPE) after asking the user");
if (doVercel && !a["approve-public"] && process.env.HARNESS_ALLOW_PUBLIC_DEPLOY !== "1")
  asks.push("Vercel deploys are public: re-run with --approve-public after the user says yes (unattended: HARNESS_ALLOW_PUBLIC_DEPLOY=1)");
if (asks.length) finish(2, { needs: asks });

/** Run a command in the demo. Output is captured (never echoed) unless `show`. */
const run = (cmd, argv, { input, show = false, allowFail = false } = {}) => {
  const r = spawnSync(cmd, argv, {
    cwd: target,
    input,
    encoding: "utf8",
    stdio: show ? ["pipe", "inherit", "inherit"] : "pipe",
    env: { ...process.env, NODE_OPTIONS: "" },
  });
  if (r.status !== 0 && !allowFail) throw new Error(`${cmd} ${argv.slice(0, 3).join(" ")} failed: ${(r.stderr || r.stdout || "").trim().split("\n").slice(-3).join(" | ")}`);
  return { ok: r.status === 0, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
};

/* ------------------------------------------------------------ preconditions */
STEP("Preconditions");
const report = path.join(target, "qa/report.md");
const reportText = fs.existsSync(report) ? fs.readFileSync(report, "utf8") : "";
if (!/^# QA gate: PASSED/m.test(reportText) || /Verdict:\s*FAIL/.test(reportText))
  finish(2, { needs: ["the QA gate hasn't passed (qa/report.md): run bin/gate.mjs and the brand review first"] });
OK("QA gate passed");

if (run("git", ["status", "--porcelain"]).out.trim()) finish(2, { needs: ["uncommitted changes in the demo: commit them first"] });
const tracked = run("git", ["ls-files"]).out.split("\n").filter(Boolean);
if (tracked.some((f) => /(^|\/)\.env(\.local|\.production|\.development)?$/.test(f)))
  finish(2, { needs: ["an .env file is tracked by git: remove it from the repo before deploying"] });
const secrets = Object.entries(readEnvFile(path.join(target, ".env.local")))
  .filter(([k, v]) => /TOKEN|SECRET|KEY/.test(k) && v && v.length >= 12)
  .map(([, v]) => v);
const leaked = tracked.filter((f) => {
  const p = path.join(target, f);
  if (!fs.existsSync(p) || fs.statSync(p).size > 2_000_000) return false;
  const text = fs.readFileSync(p, "utf8");
  return secrets.some((s) => text.includes(s));
});
if (leaked.length) finish(2, { needs: [`a secret from .env.local appears in tracked files: ${leaked.join(", ")}`] });
OK("No secrets in tracked files");

/* --------------------------------------------------------------- site URL */
// Deployed builds need absolute URLs (metadata, Live Preview) from the host, not localhost. Vercel provides the
// production domain at build time; locally the demo keeps its port.
const configPath = path.join(target, "aces.config.ts");
const config = fs.readFileSync(configPath, "utf8");
const literal = config.match(/^(\s*)url: "http:\/\/localhost:(\d+)",/m);
if (literal) {
  fs.writeFileSync(
    configPath,
    config.replace(
      literal[0],
      `${literal[1]}// Deployed: the host's production domain (Vercel sets VERCEL_PROJECT_PRODUCTION_URL). Local: the demo's port.\n` +
        `${literal[1]}url: process.env.VERCEL_PROJECT_PRODUCTION_URL ? \`https://\${process.env.VERCEL_PROJECT_PRODUCTION_URL}\` : "http://localhost:${literal[2]}",`,
    ),
  );
  run("git", ["add", "aces.config.ts"]);
  run("git", ["commit", "-m", "chore(deploy): site URL from the host's production domain"]);
  OK("aces.config.ts site.url follows the deployment");
}

/* --------------------------------------------------------------- GitHub */
if (doGit) {
  STEP("GitHub");
  if (!run("gh", ["auth", "status"], { allowFail: true }).ok && !process.env.GH_TOKEN && !process.env.GITHUB_TOKEN)
    finish(2, { needs: ["GitHub: sign in with `gh auth login` or set GH_TOKEN in the environment"] });
  const owner = gitOwner || run("gh", ["api", "user", "--jq", ".login"]).out.trim();
  const visibility = a.visibility || process.env.HARNESS_GIT_VISIBILITY || "private";
  const repo = `${owner}/${slug}`;
  const origin = run("git", ["remote", "get-url", "origin"], { allowFail: true });
  const branch = run("git", ["branch", "--show-current"]).out.trim() || "main";
  if (origin.ok) {
    if (!origin.out.includes(`${repo}.git`) && !origin.out.trim().endsWith(repo)) WARN(`origin is ${origin.out.trim()} (not ${repo}); pushing there`);
    run("git", ["push", "-u", "origin", branch]);
    OK(`Pushed ${branch} to origin`);
  } else {
    if (run("gh", ["repo", "view", repo], { allowFail: true }).ok)
      finish(2, { needs: [`GitHub repo ${repo} already exists and isn't this demo's origin. Never overwritten: add it as origin yourself, or use another --owner`] });
    run("gh", ["repo", "create", repo, `--${visibility}`, "--source", ".", "--remote", "origin", "--push", "--description", `${state.brand} demo (${state.project}), built by Demo MK I`]);
    OK(`Created ${visibility} repo ${repo} and pushed ${branch}`);
  }
  result.git = { repo, url: `https://github.com/${repo}`, visibility, branch };
  writeState(target, { deploy: deployMode, deployment: { ...(state.deployment ?? {}), git: result.git } });
}

/* --------------------------------------------------------------- Vercel */
if (doVercel) {
  STEP("Vercel");
  if (!run("vercel", ["whoami"], { allowFail: true }).ok) finish(2, { needs: ["Vercel: sign in with `vercel login` or set VERCEL_TOKEN in the environment"] });
  const scope = vercelScope;
  const scopeArgs = scope ? ["--scope", scope] : [];
  if (!scope) WARN("no --scope: using the Vercel CLI's default team");

  const linked = fs.existsSync(path.join(target, ".vercel/project.json"));
  if (!linked) {
    if (run("vercel", ["project", "inspect", slug, ...scopeArgs], { allowFail: true }).ok)
      finish(2, { needs: [`Vercel project ${slug} already exists in ${scope ?? "this scope"} and isn't linked to this demo. Never reused: link it yourself (vercel link) or pick another scope`] });
    run("vercel", ["project", "add", slug, ...scopeArgs]);
    run("vercel", ["link", "--yes", "--project", slug, ...scopeArgs]);
    // `project add` creates the project without framework detection ("Other" serves public/ as a static site).
    run("vercel", ["api", `/v9/projects/${slug}`, "-X", "PATCH", "-f", "framework=nextjs", ...scopeArgs]);
    const gi = path.join(target, ".gitignore");
    if (!fs.readFileSync(gi, "utf8").split("\n").includes(".vercel")) fs.appendFileSync(gi, "\n.vercel\n");
    OK(`Created and linked project ${slug}`);
  } else OK(`Using the linked project ${slug}`);
  const fw = run("vercel", ["api", `/v9/projects/${slug}`, ...scopeArgs], { allowFail: true }).out.match(/"framework":\s*"?([a-z0-9-]+|null)/)?.[1];
  if (fw !== "nextjs") {
    run("vercel", ["api", `/v9/projects/${slug}`, "-X", "PATCH", "-f", "framework=nextjs", ...scopeArgs]);
    OK("Framework set to Next.js");
  }

  // Env vars for the site (never the management token: the site doesn't need it at runtime).
  const env = readEnvFile(path.join(target, ".env.local"));
  // The site can't render without these: a missing or rejected one stops the deploy instead of shipping a 500.
  const REQUIRED = ["NEXT_PUBLIC_CF_SPACE", "NEXT_PUBLIC_CF_ACCESS_TOKEN", "NEXT_PUBLIC_CF_PREVIEW_ACCESS_TOKEN"];
  const missing = REQUIRED.filter((k) => !env[k]);
  if (missing.length) finish(2, { needs: [`.env.local is missing ${missing.join(", ")} (run the environment and scaffold phases)`] });
  const keys = Object.keys(env).filter((k) => k !== "NEXT_CF_MANAGEMENT_TOKEN" && !k.startsWith("VERCEL_") && env[k]);
  const rejected = [];
  for (const k of keys) {
    for (const t of ["production", "preview"]) {
      // NEXT_PUBLIC_* ship to the browser by design (ACES reads the CF tokens client-side): type config. The CLI
      // refuses credential-looking NEXT_PUBLIC_ names without an explicit type. Everything else is a secret.
      const type = k.startsWith("NEXT_PUBLIC_") ? ["--type", "config"] : ["--sensitive"];
      const r = run("vercel", ["env", "add", k, t, "--force", "--yes", ...type, ...scopeArgs], { input: env[k], allowFail: true });
      if (!r.ok) {
        WARN(`env ${k} (${t}) not set: ${r.out.trim().split("\n").pop()}`);
        if (REQUIRED.includes(k)) rejected.push(`${k} (${t})`);
      }
    }
  }
  if (rejected.length) finish(1, { needs: [`Vercel refused required env vars: ${rejected.join(", ")}. Nothing was deployed`] });
  OK(`Env vars: ${keys.join(", ")} (production + preview)`);

  STEP("Deploying to production (remote build)");
  const dep = run("vercel", ["deploy", "--prod", "--yes", ...scopeArgs]);
  const deploymentUrl = dep.out.match(/https:\/\/[^\s]+\.vercel\.app/g)?.pop();
  if (!deploymentUrl) throw new Error("couldn't read the deployment URL");
  // The stable production domain (not the per-deployment URL).
  const domains = run("vercel", ["api", `/v9/projects/${slug}/domains`, ...scopeArgs], { allowFail: true }).out;
  const names = [...domains.matchAll(/"name":\s*"([^"]+)"/g)].map((m) => m[1]);
  const prodUrl = names.length ? `https://${names.find((n) => !n.endsWith(".vercel.app")) ?? names[0]}` : deploymentUrl;
  OK(`Deployed: ${prodUrl}`);

  STEP("Exposure: public");
  // Always public. Vercel Authentication off on every deployment, then proven with an unauthenticated request.
  const prot = run("vercel", ["project", "protection", "disable", slug, "--sso", ...scopeArgs], { allowFail: true });
  if (prot.ok) OK("Vercel Authentication off");
  else WARN(`couldn't turn off Vercel Authentication: ${prot.out.trim().split("\n").pop()}. Turn it off in Project → Settings → Deployment Protection`);
  let publicStatus = null;
  for (let i = 0; i < 6 && publicStatus !== 200; i++) {
    if (i) await new Promise((r) => setTimeout(r, 5000));
    publicStatus = await fetch(prodUrl, { redirect: "manual" }).then((r) => r.status, () => null);
  }
  if (publicStatus === 200) OK(`${prodUrl} answers 200 without signing in`);
  else WARN(`${prodUrl} answered ${publicStatus ?? "nothing"} without signing in (expected 200): check Deployment Protection`);

  if (a["connect-git"] && result.git) {
    const g = run("vercel", ["git", "connect", "--yes", ...scopeArgs], { allowFail: true });
    (g.ok ? OK : WARN)(g.ok ? "Vercel project connected to the GitHub repo (pushes deploy)" : `git connect: ${g.out.trim().split("\n").pop()}`);
  }

  // Live Preview: two preview environments in Contentful. "ACES Live Preview" (managed by `aces previews`) stays
  // on local dev; "Production (Vercel)" is a copy of its per-type URLs on the production domain, re-synced on
  // every deploy, so `aces previews` never moves local Live Preview to production or back.
  if (a.previews !== false && a["no-previews"] !== true) {
    const port = state.port ?? 3000;
    const local = run("pnpm", ["exec", "aces", "previews", "--site-url", `http://localhost:${port}`], { allowFail: true });
    (local.ok ? OK : WARN)(local.ok ? `Live Preview "ACES Live Preview" → http://localhost:${port}` : `aces previews failed: ${local.out.trim().split("\n").pop()}`);
    try {
      const envFile = readEnvFile(path.join(target, ".env.local"));
      const token = process.env.CONTENTFUL_MANAGEMENT_TOKEN || envFile.NEXT_CF_MANAGEMENT_TOKEN;
      const space = state.space || envFile.NEXT_PUBLIC_CF_SPACE;
      const list = await cma(token, "GET", `/spaces/${space}/preview_environments?limit=100`);
      const base = list.items.find((e) => e.name === "ACES Live Preview");
      if (!base) throw new Error('no "ACES Live Preview" environment (run aces previews)');
      const name = "Production (Vercel)";
      // Configurations read back carry contentType AND entityType/entityId, and the API refuses both on the way in
      // (400 "content_type and entity_type are mutually exclusive", LifeLabs finding 12): send contentType only.
      // A PUT doesn't replace the list either (it appended a second copy of every type in testing), so the
      // environment is never PUT: left alone when it already matches, otherwise replaced by exactly one new one.
      const configurations = base.configurations.map(({ entityType, entityId, ...c }) => (void entityType, {
        ...c,
        contentType: c.contentType ?? entityId,
        url: c.url.replace(/^https?:\/\/[^/]+/, prodUrl),
      }));
      const body = { name, description: `${prodUrl} (synced by Demo MK I on deploy)`, configurations };
      const shape = (cfgs) =>
        JSON.stringify(cfgs.map((c) => [c.contentType ?? c.entityId, c.url, c.enabled !== false, Boolean(c.example)]).sort());
      const same = list.items.filter((e) => e.name === name);
      const current = same.find((e) => e.configurations.length === configurations.length && shape(e.configurations) === shape(configurations));
      for (const x of same.filter((e) => e !== current))
        await cma(token, "DELETE", `/spaces/${space}/preview_environments/${x.sys.id}`, undefined, { "X-Contentful-Version": String(x.sys.version) });
      if (current) OK(`Live Preview "${name}" already up to date`);
      else {
        if (same.length) WARN(`Replacing the "${name}" Live Preview environment (its URLs or content types changed)`);
        await cma(token, "POST", `/spaces/${space}/preview_environments`, body);
      }
      OK(`Live Preview "${name}" → ${prodUrl} (${configurations.length} content types)`);
    } catch (e) {
      WARN(`production Live Preview not synced: ${e.message}`);
    }
  }

  result.vercel = { project: slug, scope: scope ?? null, url: prodUrl, deploymentUrl, exposure: "public", publicStatus, previews: ["local", "production"] };
  writeState(target, { deploy: deployMode, deployment: { ...(readState(target)?.deployment ?? {}), vercel: { ...result.vercel, at: new Date().toISOString() } } });
}

// Record the deployment (and .gitignore's .vercel line) in the demo's history.
if (run("git", ["status", "--porcelain"]).out.trim()) {
  run("git", ["add", "-A"]);
  run("git", ["commit", "-m", "chore(deploy): record deployment"]);
  if (result.git) run("git", ["push", "origin", result.git.branch]);
}

STEP("Deployed");
if (result.git) OK(`GitHub: ${result.git.url} (${result.git.visibility})`);
if (result.vercel) OK(`Vercel: ${result.vercel.url} (${result.vercel.exposure})`);
finish(0, { done: true });
