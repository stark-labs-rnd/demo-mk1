---
name: demo-components
description: Demo MK I phase 7. Make the components in PLAN.md - customize ACES components first (restyle, add fields/variants such as a brand hero), and only then add new ones with `aces component add`, keeping Live Preview and Optimization working.
---

# Phase 7: Components

`$HARNESS` = `<this skill dir>/../..`. Rules: `$HARNESS/rules/aces.md` and `$HARNESS/rules/implementation.md`
(folder structure, server first, data fetching, clean code). Conventions: `$DEMO/AGENTS.md`.

## For each row in PLAN.md → Components

- **Restyle:** skin CSS only (already done in theme), plus any markup tweaks in `ui.tsx`.
- **Extend** (the common case: "make the ACES hero look like their hero"):
  1. Add the fields to `scripts/demo/setup-models.mjs` (`upsertType("hero", { fields: [...] })`) and run
     `pnpm demo:models`.
  2. Add them to the component's GraphQL fragment in `services.ts`.
  3. Render them in `ui.tsx`, including `ContentfulLivePreview.getProps({ entryId, fieldId, locale })` on each
     editable element.
  4. Run `pnpm exec aces models export`.
- **Server first:** every render stays a server component (no `"use client"`; `rules/implementation.md` § 3).
  Interaction goes in a small client child, or better, plain HTML (a GET form).
- **New:**
  ```bash
  pnpm exec aces component add "<Name>" --description "<one line>" [--optimization|--no-optimization]
  ```
  It writes `index.tsx` (the `Cf<Name>` entry point; don't edit), `server.tsx`, `client.tsx`, `ui.tsx`, `services.ts`
  and `skeleton.tsx`. Fill in `services.ts`, `ui.tsx` and `skeleton.tsx`, and add fields through `setup-models.mjs`.
  **Remove the `"use client"` the scaffold puts on `ui.tsx`** unless the component itself is interactive (the gate's
  `rsc` check fails otherwise; `rules/implementation.md` § 3). Optimize it
  if a scenario uses it as a baseline.

**Dynamic Tags:** if a scenario uses one (for example "Hi {{first name}}" in the persona hero), the hero needs a
rich-text headline: add `richHeadline` (`F.richText(..., ["nt_mergetag"])`) and render it through ACES's rich text
renderer when it's set.

## After all of them

```bash
pnpm exec aces sync && pnpm exec aces sync --contentful && pnpm typecheck && pnpm lint && pnpm build
```

## Exit check

Every component in the plan is in `aces.config.ts` (or is an extended ACES one), the build passes, and each one
renders a quick test entry in Draft Mode with Live Preview field-tagging. Delete the test entries afterwards.
Only those test entries, because you created them.
