---
name: demo-scaffold
description: Demo MK I phase 5. Scaffold the ACES Brand Site (pinned create-aces-app, unstyled, Optimization on, no demo content) into the target folder against the space from the environment phase, apply the harness templates (seed scripts, scenario, demo panel, fake login, fake channels, QA), and verify it builds.
---

# Phase 5: Scaffold

`$HARNESS` = `<this skill dir>/../..`.

## Steps

1. Run the scaffold. It reads the space, environment and API key from `.harness.json` (the environment phase wrote
   them) and the management token from the environment. The tokens never appear on the command line:
   ```bash
   node $HARNESS/bin/scaffold.mjs --target $DEMO --brand "<Brand>" [--components Hero,Banner,Lockup]
   ```
   It does the following:
   - Reads the Delivery and Preview tokens from the API key `<brand>-<project> (Demo MK I)`. The space comes only from `.harness.json`, never
     from `CONTENTFUL_SPACE_ID`, so ACES's models only land in a space the environment phase created or checked empty.
   - Runs `create-aces-app@<pin> --yes --template brand-site --skin none --optimization --no-demo-content`, which builds next to the
     target and moves in beside `brief.md`, `research/` and `PLAN.md`.
   - Applies the templates.
   - Uses dev port 3000 (the workspace standard; another only when asked, `--port`) and writes `.harness.json`.
   Pass `--components` for any other components the plan optimizes.
2. **Wire the demo features** (the templates add files; these edits connect them):
   - `src/app/layout.tsx`: render `<DemoPanel />` after the footer, inside `<body>`, only when `!isEnabled`
     (live site). Import it by path: `import { DemoPanel } from "@aces/features/lib/demo/demo-panel";`.
   - If there's no login (`scenario.json` → `"login": false`), delete `src/app/[lang]/login/` and
     `src/libs/features/lib/demo/login-cards.tsx`, and remove `/login` from `qa/pages.json`.
   - Make sure `tsconfig.json` has `"resolveJsonModule": true` (Next's default).
   - **Preview panel on the live site** (a harness decision: ACES mounts it only in Draft Mode by design, and demos
     need it on the deployed site): `git apply $HARNESS/rules/reference/live-preview-panel.patch`
     from `$DEMO`, then commit. If it doesn't apply cleanly (another ACES version), port it by hand; the why and the
     pieces are in `rules/optimization.md` → Preview panel. It is not a finding: log it in `FINDINGS.md` only if
     the patch fails or breaks something.
3. Read `$DEMO/AGENTS.md` (ACES's own guide for this version). It overrides general Next.js knowledge.
4. Verify:
   ```bash
   cd $DEMO && pnpm typecheck && pnpm lint && pnpm build && pnpm exec aces doctor
   ```
   `doctor` may warn about content that isn't seeded yet. It must not fail on env, tokens or the model. If it fails
   **Experience API**, the environment isn't connected to a data bucket yet: a fresh connection takes a minute to go
   live, so re-run `doctor`; if it still fails, re-run the environment phase (`bin/environment.mjs`), not demo code.
5. Commit everything, including `brief.md`, `research/` (without large screens) and `PLAN.md`:
   `demo(scaffold): ACES <version> + MK I templates`.

## Exit check

The build passes, `aces doctor` shows no errors, and `pnpm dev` serves `/` on the port in `.harness.json`.
