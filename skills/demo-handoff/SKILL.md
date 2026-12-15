---
name: demo-handoff
description: Demo MK I phase 12. Finish the demo - write the actions-only DEMO.md run sheet, prove reset works, record findings, commit, push, and deploy only if the brief asks (asking before anything public).
---

# Phase 12: Handoff

`$HARNESS` = `<this skill dir>/../..`. Template: `$HARNESS/templates/DEMO.md`.

## Steps

1. **Command center:** `/command-center` lists every link the presenter needs. Add demo-specific ones (mock APIs,
   pages that show the custom content types) to `demo/scenario.json` → `commandCenter.links`, and check that every
   link on the page returns 200.
2. **DEMO.md: actions only.** Every step is a click, a URL or a command, with no talk track and no paragraphs. Fill
   it from `scenario.json` and `PLAN.md`: prep, tabs, the run (tour → Live Preview edit → build it live → persona
   → intent → outbound → A/B → show the setup), reset, personas table, gotchas. About one screen long.
3. **Walk it:** run `pnpm demo:reset`, then follow `DEMO.md` top to bottom against the running site (browser tools or
   Playwright). Fix any step that doesn't work exactly as written. Run reset again at the end and confirm the
   site is back to its baseline.
4. **FINDINGS.md:** list every framework workaround (`grep -rn "FINDINGS:" src`) and every harness gap you hit.
5. **README:** add a short "Demo" section at the top of the demo's `README.md` that points to `DEMO.md`.
6. **Commit** `demo(handoff): run sheet + reset`. Pushing is part of the deploy step.
7. **Deploy**, if `brief.md` → Deployment (or `HARNESS_DEPLOY`) isn't `none`. Only after the gate passed:
   ```bash
   node $HARNESS/bin/deploy.mjs --target $DEMO [--git] [--vercel --approve-public] --owner <github owner> [--scope <vercel team>]
   ```
   - **Credentials** come from the workspace: `gh` / `vercel` CLI logins, or `GH_TOKEN` / `VERCEL_TOKEN`. Never ask
     for a token in chat. Owner, visibility and team come from the brief, `HARNESS_GIT_OWNER`,
     `HARNESS_GIT_VISIBILITY`, `VERCEL_SCOPE`, or one question (attended).
   - **git:** creates the private repo `<owner>/<brand>-<project>` and pushes (or pushes to the demo's own origin).
     It never takes over an existing repo.
   - **vercel:** creates the Vercel project `<brand>-<project>` (framework Next.js), sets the site's env vars from
     `.env.local` (never the management token, never `VERCEL_*`), and deploys to production. It never takes over an
     existing project.
   - **Owner and team:** attended, ask which GitHub owner and Vercel team before the first deploy and pass `--owner`
     / `--scope` (the script stops without them). Never run `deploy.mjs` to look at its options: `--help` prints them.
   - **Exposure:** Vercel deploys are **always public** (Vercel Authentication off, checked with a signed-out request).
     So a Vercel deploy is a stop: attended, ask, then pass `--approve-public`; unattended, only with
     `HARNESS_ALLOW_PUBLIC_DEPLOY=1`, otherwise record it under
     **Blocked** in `DEMO.md`.
   - **Two Live Previews** in Contentful: "ACES Live Preview" stays on local dev (`localhost:<port>`), and
     "Production (Vercel)" points the same content types at the production domain. Both are kept in sync on every
     deploy; editors pick one in the entry sidebar. The Personalization preview panel must load in both: run
     `qa/preview.spec.ts` with `DEMO_BASE_URL=<production url>` after the deploy.
   - Add the production URL and the repo to `DEMO.md` (Setup), then commit.
8. **Report** to the user, short:
   - the local URL and port
   - the scenarios and how to trigger them
   - what's blocked or worth knowing (findings)
   - where `DEMO.md` is

## Exit check

The `HARNESS.md` **Definition of done** is met.
