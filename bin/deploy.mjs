#!/usr/bin/env node
/**
 * Deploy phase: push the demo to GitHub and/or deploy it on Vercel.
 *
 *   node bin/deploy.mjs --target <dir> [--git] [--vercel] [--owner <github owner>] [--visibility private|public]
 *                       [--scope <vercel team>] [--public --approve-public] [--no-previews] [--connect-git] [--json]
 *
 * Credentials come from the workspace, never from the prompt: `gh` / `vercel` CLI logins, or GH_TOKEN and
 * VERCEL_TOKEN in the environment. Tokens are only ever passed through the environment and stdin.
 *
 * Rules:
 *   - Only after the QA gate passed (qa/report.md "QA gate: PASSED", no failing brand review) and with a clean tree.
 *   - Never pushes .env.local or any value from it (scans tracked files first).
 *   - GitHub: creates <owner>/<slug> (private by default) or pushes to the demo's own `origin`. Refuses an
 *     existing repo of that name that isn't this demo's origin.
 *   - Vercel: creates project <slug> in the scope, or reuses the one linked in .vercel/. Refuses an existing
 *     project of that name it didn't link. Sets the site's env vars from .env.local, except the management token
 *     (the site never needs it at runtime). Deploys to production.
 *   - Exposure: protected (Vercel Authentication on all deployments) unless --public, which also needs
 *     --approve-public (an attended yes, or HARNESS_ALLOW_PUBLIC_DEPLOY=1 for an unattended run).
 *   - Live Preview: "ACES Live Preview" stays on local dev; a second preview environment "Production (Vercel)"
 *     gets the same URLs on the production domain (re-synced each deploy). --no-previews skips it.
 * Writes the result to .harness.json → deploy. Exit codes: 0 done · 1 error · 2 needs input/approval.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

import { args, cma, fail, ok, readEnvFile, readState, step, warn, writeState } from "./lib/common.mjs";

const a = args();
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
  const owner = a.owner || process.env.HARNESS_GIT_OWNER || run("gh", ["api", "user", "--jq", ".login"]).out.trim();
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
  const scope = a.scope || process.env.VERCEL_SCOPE || process.env.VERCEL_ORG_ID;
  const scopeArgs = scope ? ["--scope", scope] : [];
  const publicDeploy = Boolean(a.public || process.env.HARNESS_DEPLOY_EXPOSURE === "public" || state.deployExposure === "public");
  if (publicDeploy && !a["approve-public"] && process.env.HARNESS_ALLOW_PUBLIC_DEPLOY !== "1")
    finish(2, { needs: ["a public URL needs approval: re-run with --approve-public after the user says yes (unattended: HARNESS_ALLOW_PUBLIC_DEPLOY=1)"] });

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
  const keys = Object.keys(env).filter((k) => k !== "NEXT_CF_MANAGEMENT_TOKEN" && !k.startsWith("VERCEL_") && env[k]);
  for (const k of keys) {
    for (const t of ["production", "preview"]) {
      const sensitive = !k.startsWith("NEXT_PUBLIC_") ? ["--sensitive"] : [];
      const r = run("vercel", ["env", "add", k, t, "--force", "--yes", ...sensitive, ...scopeArgs], { input: env[k], allowFail: true });
      if (!r.ok) WARN(`env ${k} (${t}) not set: ${r.out.trim().split("\n").pop()}`);
    }
  }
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

  STEP("Exposure");
  const action = publicDeploy ? "disable" : "enable";
  const prot = run("vercel", ["project", "protection", action, slug, "--sso", ...scopeArgs], { allowFail: true });
  if (prot.ok) OK(publicDeploy ? "Public: Vercel Authentication off" : "Protected: Vercel Authentication on");
  else WARN(`couldn't ${action} Vercel Authentication: ${prot.out.trim().split("\n").pop()}. Set it in Project → Settings → Deployment Protection`);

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
      const configurations = base.configurations.map((c) => ({ ...c, url: c.url.replace(/^https?:\/\/[^/]+/, prodUrl) }));
      const body = { name, description: `${prodUrl} (synced by Demo MK I on deploy)`, configurations };
      const existing = list.items.find((e) => e.name === name);
      if (existing) await cma(token, "PUT", `/spaces/${space}/preview_environments/${existing.sys.id}`, body, { "X-Contentful-Version": String(existing.sys.version) });
      else await cma(token, "POST", `/spaces/${space}/preview_environments`, body);
      OK(`Live Preview "${name}" → ${prodUrl} (${configurations.length} content types)`);
    } catch (e) {
      WARN(`production Live Preview not synced: ${e.message}`);
    }
  }

  result.vercel = { project: slug, scope: scope ?? null, url: prodUrl, deploymentUrl, exposure: publicDeploy ? "public" : "protected", previews: ["local", "production"] };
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
