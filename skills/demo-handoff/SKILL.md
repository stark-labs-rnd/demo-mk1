---
name: demo-handoff
description: Demo MK I phase 12. Finish the demo - write the actions-only DEMO.md run sheet, prove reset works, record findings, commit, push, and deploy only if the brief asks (asking before anything public).
---

# Phase 12: Handoff

`$HARNESS` = `<this skill dir>/../..`. Template: `$HARNESS/templates/DEMO.md`.

## Steps

1. **DEMO.md: actions only.** Every step is a click, a URL or a command, with no talk track and no paragraphs. Fill
   it from `scenario.json` and `PLAN.md`: prep, tabs, the run (tour → Live Preview edit → build it live → persona
   → intent → outbound → A/B → show the setup), reset, personas table, gotchas. About one screen long.
2. **Walk it:** run `pnpm demo:reset`, then follow `DEMO.md` top to bottom against the running site (browser tools or
   Playwright). Fix any step that doesn't work exactly as written. Run reset again at the end and confirm the
   site is back to its baseline.
3. **FINDINGS.md:** list every framework workaround (`grep -rn "FINDINGS:" src`) and every harness gap you hit.
4. **README:** add a short "Demo" section at the top of the demo's `README.md` that points to `DEMO.md`.
5. **Commit** `demo(handoff): run sheet + reset`. **Push** only if a remote exists and the gate passed.
6. **Deploy**, if `brief.md` → Deployment isn't `none`:
   - `vercel-preview`: deploy a preview with Deployment Protection on. Afterwards, run `pnpm exec aces previews`
     with the preview URL so Live Preview points at it.
   - `vercel-production`, or any public URL: **stop and ask first**, even when unattended. Unattended, record it
     under **Blocked** in `DEMO.md`.
   - Set the env vars on the host from `.env.local` (never print them).
7. **Report** to the user, short:
   - the local URL and port
   - the scenarios and how to trigger them
   - what's blocked or worth knowing (findings)
   - where `DEMO.md` is

## Exit check

The `HARNESS.md` **Definition of done** is met.
