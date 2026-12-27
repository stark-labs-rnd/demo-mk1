---
name: demo-environment
description: Demo MK I phase 3. Make the Contentful side ready with the management token alone - create a new space with the nice name of <brand>-<project>, e.g. "ASPCA Marketing Site" (with approval), or use a given space only if it is empty, create the API key (space ID, Delivery and Preview tokens), install the Contentful Personalization app, connect the space environment to the Development data bucket, and make sure the Personalization content types exist.
---

# Phase 3: Environment

`$HARNESS` = `<this skill dir>/../..`. Runs after research, so the space is named for the brand you researched.

## Steps

1. **Dry run.** It changes nothing when a space would be created:
   ```bash
   node $HARNESS/bin/environment.mjs --target $DEMO --brand "<Brand>" --project <project> --json
   ```
   - Exit `0`: the space (given, or recorded in `.harness.json` by an earlier run) is ready. Go to step 3.
   - Exit `2`: an input is missing; `needs` says which. The usual one is `organizationId`, when the token can
     see several organizations: ask which one (`organizations` lists id and name), or read `CONTENTFUL_ORGANIZATION_ID`.
     Re-run with `--org <id>`.
   - Exit `3`: it would create a space. `wouldCreate` has the name and organization.
2. **Approval to create.** Creating a space is a stop (`HARNESS.md`):
   - **Attended:** ask once, in one question: *"Create the space `<Nice Name>` (from `wouldCreate.name`) in <org name>, install Contentful
     Personalization (accepting its Marketplace terms) and connect it to the Development data bucket?"* On yes, re-run
     with `--create`.
   - **Unattended:** add `--create` only if `HARNESS_ALLOW_SPACE_CREATE=1` is set. Otherwise it's blocked: write
     it under **Blocked** in `DEMO.md` and end the run (no later phase can work without a space).
   ```bash
   node $HARNESS/bin/environment.mjs --target $DEMO --brand "<Brand>" --project <project> --create
   ```
3. **What it did** (each step is skipped when it's already in place, so re-running is safe):
   - Space: created with the demo's nice name, capital case with spaces for dashes (`aspca-marketing-site` →
     "ASPCA Marketing Site"; the brand keeps its capitals) (en-US), and it waits for `master` to be ready. A folder that already
     recorded its space resumes it. A space given with `--space` / `CONTENTFUL_SPACE_ID` is used only if it holds
     no content types, entries or assets (Personalization's `nt_*` types aside).
   - API key `<brand>-<project> (Demo MK I)`: its Delivery and Preview tokens are what the scaffold puts in `.env.local`.
     Tokens are never printed or written by this phase.
   - Contentful Personalization app installed on the environment.
   - The environment connected to the **Development** data bucket (`--data-bucket <slug>` or `HARNESS_DATA_BUCKET`
     for another). If the space is already connected to a different bucket, it keeps it and warns; `--rebucket`
     moves it, but only with the user's OK, because it moves where that space's analytics go.
   - An Experience API probe: one real page event must get a profile back (`"experienceApi": "live"`). If it
     still 404s, the script re-saves the same connection once (`"resavedConnection": true`) and probes again.
   - `nt_mergetag`, `nt_audience` and `nt_experience` content types, created from the harness's definitions if
     the app didn't create them.
   - `.harness.json` gets `slug`, `project`, `space`, `organization`, `environment`, `apiKeyId`, `dataBucket`.
4. Update `$DEMO/brief.md`'s harness block with the space id and environment (never tokens).

## Exit check

Re-running `node $HARNESS/bin/environment.mjs --target $DEMO --brand "<Brand>"` exits `0` with "Environment ready"
and creates nothing (`"created": []` with `--json`).

## If it fails

Search `$HARNESS/rules/known-issues.md` for the error first.

- **Experience API still 404 after the re-save** (`"experienceApi": "not-found"`): carry on with the phases
  that don't need Optimization, and re-run this phase before Optimization; it usually goes live within minutes.
- **Never overwrite a space.** Exit 2 because a space has content, a space with the demo name already exists, or the
  folder belongs to another demo: don't work around it. Attended, ask for another project name (for example
  `<project>-2`) or another folder. Unattended, write it under **Blocked**.
- **Personalization token or data bucket errors (401/403):** the organization may lack a Personalization
  entitlement. Stop and report. Don't work around it.
- **Space quota reached:** stop and report. Never delete a space to make room.
- **The app's backend changed** (a 404 from `*.ninetailed.co`): finish the install, then ask the user to open
  Apps → Contentful Personalization in the space and pick the Development data bucket, and log it in `FINDINGS.md`
  as a harness gap.
