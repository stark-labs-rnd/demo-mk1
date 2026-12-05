# Changelog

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
