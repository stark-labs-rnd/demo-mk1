# Changelog

## 0.2.0

- New **environment** phase (3), after research: `bin/environment.mjs` makes the Contentful side ready with the
  management token alone. It creates the space "<Brand> Demo" (with approval: `--create`, attended yes or
  `HARNESS_ALLOW_SPACE_CREATE=1`), the API key "<Brand> demo (MK I)", installs Contentful Personalization,
  connects the environment to the Development data bucket, and creates the `nt_*` content types if the app hasn't.
  Idempotent; given an existing space it fills in only what's missing.
- A space ID is no longer a required input. New optional inputs: `organizationId`, `dataBucket`.
- The scaffold reads the space and API key from `.harness.json`; the run's recorded space wins over env vars.
- Preflight: no space means "will be created" (needs an organization); a missing Personalization app no longer blocks.
- Phases renumbered: plan is 4 through handoff 12.

## 0.1.0 (2026-12-04)

First version of Demo MK I.

- Inputs: one brief (Overview / Custom Content Types / Personalization/Optimization / Deployment) plus `CONTENTFUL_*`
  env vars, filled from the prompt, `HARNESS_BRIEF`, the environment, or by asking.
- Framework pin: `create-aces-app@1.2.2`, marketing website, Unstyled, Optimization (Hero, Banner, Lockup).
- Phases and skills: intake, research, plan, scaffold, theme, components, content types, seed, optimization, QA, handoff.
- Agents: `researcher` (parallel brand research) and `qa` (brand review of the screenshots).
- Templates copied into each demo:
  - Seed scripts: `lib.mjs`, models, content, optimization, reset.
  - `scenario.json`, the Demo panel, the fake login (Experience API identify), and the fake social and email pages.
  - Playwright QA, plus the PLAN, DEMO, RESEARCH and FINDINGS docs.
- bin: `preflight`, `scaffold` (API keys + create-aces-app + templates), `apply-templates`, `gate`.
