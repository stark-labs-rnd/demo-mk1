---
name: demo-plan
description: Demo MK I phase 3. Turn the brief and research into PLAN.md (pages, ACES component decisions, custom content types, the Optimization scenarios and personas, the authoring story) and the first draft of demo/scenario.json. Stops for approval when a human is present.
---

# Phase 3: Plan

`$HARNESS` = `<this skill dir>/../..`. Template: `$HARNESS/templates/PLAN.md`.

## Steps

1. **Pages:** Home plus 4–8 pages.
   - A destination page for each scenario: the intent category, the campaign target, and the account page if
     there's a login.
   - Pages for each custom content type: listing and detail.
   - One "about" or "solutions" page if the Overview needs it.
   Keep it small enough to finish well.
2. **Components:** for each section of each page, decide *reuse*, *restyle*, *extend* or *new*, using
   `$HARNESS/rules/aces.md`, with the source UI's URL. Prefer extending ACES's Hero, Banner and Lockup over adding
   new components.
3. **Custom content types:** from the brief. For each one, note page vs shared vs external (mocked), its fields, its routes,
   and how many entries to seed.
4. **Optimization:** use the brief's instructions, or the default playbook (`$HARNESS/rules/optimization.md`),
   filled with real research. Name 2–3 personas with traits and a one-line overview. Choose the persona trait, the
   intent category, the campaign slug and creative, and the A/B copy.
5. **Authoring story:** one edit target (component, field, from → to) and one build-it-live draft.
6. Write `$DEMO/PLAN.md`, plus a first `$DEMO/demo/scenario.json` (template: `$HARNESS/templates/demo/scenario.json`).
   The template goes into the demo at scaffold time, so write your version to `$DEMO/demo/scenario.json` now.
   `apply-templates` never overwrites an existing file.

## Approval

- **Attended** (`.harness.json` → `attended: true`): show the user the Story, Pages, Optimization table and
  Personas (short), and ask for approval or changes. Don't scaffold until they approve. Apply their changes to
  `PLAN.md` first.
- **Unattended:** continue, and note "Plan auto-approved (unattended run)" at the top of `PLAN.md`.

## Exit check

`PLAN.md` has no `{{…}}` left, and every scenario has a trigger and an expected headline.
