---
name: demo-intake
description: Demo MK I phase 1. Collect the build inputs (brand, domain, overview, custom content types, optimization instructions, Contentful space/tokens, target folder, deployment) from the prompt, a brief file (HARNESS_BRIEF) or the environment, and ask only for what is missing. Writes brief.md and runs preflight.
---

# Phase 1: Intake

`$HARNESS` = `<this skill dir>/../..`.

## Steps

1. **Gather**, in this order. Later sources only fill gaps:
   1. The user's prompt (brand, URL, notes pasted in, a target path).
   2. `HARNESS_BRIEF`: a path to a brief or client note (the format in `$HARNESS/templates/brief.md`). If it's a
      folder, use the note that has "Use this for Demo" in it, or the newest `.md` with a URL near the top.
   3. Environment: `HARNESS_TARGET_DIR`, `HARNESS_DEPLOY`, `CONTENTFUL_SPACE_ID`, `CONTENTFUL_ENVIRONMENT`,
      `CONTENTFUL_DELIVERY_TOKEN`, `CONTENTFUL_PREVIEW_TOKEN`, `CONTENTFUL_MANAGEMENT_TOKEN`.
2. **Preflight** (it never prints secrets):
   ```bash
   node $HARNESS/bin/preflight.mjs --brief <file-if-any> --target <dir-if-known> --json
   ```
   Its `missing` and `blocking` lists are exactly what to resolve.
3. **Ask for what's missing**, all in one go, using `$HARNESS/questions/intake.md`. Never ask for a token's value in
   chat: ask the user to set the environment variable, and re-run preflight when they say it's set.
   - Unattended run (`HARNESS_UNATTENDED=1`, or nobody is answering) and a required input is missing: stop and
     report exactly which inputs are missing. Don't guess a space ID.
   - Personalization app not installed: ask the user to install **Contentful Personalization** on the space (it's an
     app install, and the harness doesn't do it). Unattended: block.
4. **Write the brief** to `$DEMO/brief.md` in the template's format. Use the brief file's sections verbatim, the
   prompt's details merged in, and the harness comment block filled in (slug, space/env, target, versions).
   **No secrets in `brief.md`.**
5. **State:** write `$DEMO/.harness.json`:
   ```json
   { "harness": "demo-mk1@<version>", "framework": "aces@<version>", "brand": "…", "slug": "…",
     "space": "…", "environment": "…", "deploy": "none", "attended": true, "phases": { "intake": "done" } }
   ```

## Exit check

`preflight --json` reports `"ready": true`, and `$DEMO/brief.md` has a brand name, a domain, and every section
present (empty sections are fine).
