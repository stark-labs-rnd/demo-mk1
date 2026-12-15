---
name: demo-intake
description: Demo MK I phase 1. Collect the build inputs (brand, domain, overview, custom content types, optimization instructions, the management token and, optionally, an existing space or the organization for a new one, target folder, deployment) from the prompt, a brief file (HARNESS_BRIEF) or the environment, and ask only for what is missing. Writes brief.md and runs preflight.
---

# Phase 1: Intake

`$HARNESS` = `<this skill dir>/../..`.

## Steps

0. **Started already?** `demo-mk1 new` (from the CLI, or run by `new-demo`) has written `$DEMO/brief.md` and
   `$DEMO/.harness.json` with the brand, project, slug and domain. Then gather only what those lack, and keep
   the brief's sections as they are.
1. **Gather**, in this order. Later sources only fill gaps:
   1. The user's prompt (brand, URL, project, notes pasted in, a target path).
   2. `HARNESS_BRIEF`: a path to a brief or client note (the format in `$HARNESS/templates/brief.md`). If it's a
      folder, use the note that has "Use this for Demo" in it, or the newest `.md` with a URL near the top.
   3. Environment: `HARNESS_PROJECT`, `HARNESS_TARGET_DIR`, `HARNESS_DEPLOY`, `CONTENTFUL_MANAGEMENT_TOKEN`, `CONTENTFUL_ORGANIZATION_ID`,
      `HARNESS_DATA_BUCKET`, and only to reuse a space: `CONTENTFUL_SPACE_ID`, `CONTENTFUL_ENVIRONMENT`,
      `CONTENTFUL_DELIVERY_TOKEN`, `CONTENTFUL_PREVIEW_TOKEN`.
   No space ID is the normal case: the environment phase (3) creates one named `<brand>-<project>`.
   **Project** names the demo (one brand has many: `marketing-site`, `portal`, `product-app`). Default
   `marketing-site`. The demo name `<brand>-<project>` is also the default target folder.
2. **Preflight** (it never prints secrets):
   ```bash
   node $HARNESS/bin/preflight.mjs --brief <file-if-any> --brand "<Brand>" --project <project> --target <dir-if-known> --json
   ```
   Its `missing` and `blocking` lists are exactly what to resolve.
3. **Ask for what's missing**, all in one go, using `$HARNESS/questions/intake.md`. Never ask for a token's value in
   chat: ask the user to set the environment variable, and re-run preflight when they say it's set.
   - Unattended run (`HARNESS_UNATTENDED=1`, or nobody is answering) and a required input is missing: stop and
     report exactly which inputs are missing. Don't guess a space ID or an organization.
   - The Personalization app, the API key and the data bucket are the environment phase's job. Don't ask about them.
4. **Write the brief** to `$DEMO/brief.md` in the template's format. Use the brief file's sections verbatim, the
   prompt's details merged in, and the harness comment block filled in (demo name, target, versions; the space is filled in by the environment phase).
   **No secrets in `brief.md`.**
5. **State:** write `$DEMO/.harness.json`:
   ```json
   { "harness": "demo-mk1@<version>", "framework": "aces@<version>", "brand": "…", "project": "marketing-site",
     "slug": "<brand>-<project>", "environment": "master", "deploy": "<from the brief's Deployment: none | git | vercel>", "attended": true, "phases": { "intake": "done" } }
   ```

   Never write `space` here: only the environment phase records a space, after checking it's new or empty.

## Exit check

`preflight --json` reports `"ready": true`, and `$DEMO/brief.md` has a brand name, a domain, and every section
present (empty sections are fine).
