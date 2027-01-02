---
name: demo-plan
description: Demo MK I phase 4. Turn the brief and research into PLAN.md (pages, ACES component decisions, custom content types, the Optimization scenarios and personas, the authoring story), the first draft of demo/scenario.json, and a high-level comp of Home plus the key page (comp/). The plan and comp are approved together; stops for approval when a human is present.
---

# Phase 4: Plan

`$HARNESS` = `<this skill dir>/../..`. Templates: `$HARNESS/templates/PLAN.md`, `$HARNESS/templates/comp/page.html`.

PLAN.md is the spec of what gets built, and its comp is part of it: they are approved together, never separately.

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
7. **Comp:** a high-level picture of what will be built, submitted with the plan.
   - Pick **Home** plus the **most important other page**, usually the main scenario's destination page (the
     intent category, or the custom type's listing). Name both, and why, in PLAN.md's `## Comp`.
   - Draw each page from `$HARNESS/templates/comp/page.html` as `$DEMO/comp/<page>.html` (`home.html`, then e.g.
     `trips.html`):
     - the sections in the order PLAN.md's Components column lists for that page (keep, reorder, repeat or delete
       the template's `data-section` blocks: header, hero, banner, lockup, card grid, listing, footer);
     - real copy from `research/content/`, images from `research/assets/` (`../research/assets/…`), and the logo;
     - the brand's colours, fonts and radius come from `comp/brand.css` (written from `research/brand.json`); add
       no colours or fonts of your own;
     - fill `<meta name="comp:name">` and `<meta name="comp:why">` (the reason this page is in the comp).
   - It's high level: layout, hierarchy, brand and copy. It is not pixel-perfect and doesn't show interactions.
   - Run `node $HARNESS/bin/comp.mjs --target $DEMO`. It writes `comp/brand.css`, checks the pages, renders
     `comp/<page>-1440.png` and `comp/<page>-390.png`, and writes `comp/comp.json`. Exit 1: fix what it lists (a
     missing page, a `{{…}}` left, a missing image) and re-run. Exit 2: the render failed; read its output (it
     installs Chromium for Playwright, or falls back to headless Chrome, by itself).
   - Look at every PNG. Fix anything that doesn't read as the brand, or that breaks at 390, and re-run.

## Approval

The plan and the comp are one submission: approve or keep planning.

- **Attended** (`.harness.json` → `attended: true`): show the user the Story, Pages, Optimization table and
  Personas (short) together with the comp images (`comp/*-1440.png`, and the 390s on request), and ask:
  **approve or keep planning**. Don't scaffold until they approve. Changes go back into `PLAN.md` and the comp
  (edit the HTML, re-run `bin/comp.mjs`), then ask again.
- **Unattended:** continue, and note "Plan and comp auto-approved (unattended run)" at the top of `PLAN.md`. The
  comp is there for review.

## Exit check

- `PLAN.md` has no `{{…}}` left, every scenario has a trigger and an expected headline, and `## Comp` lists the
  pages, the reason for each and the image paths.
- `node $HARNESS/bin/comp.mjs --target $DEMO --check` exits 0: `comp/home.html` plus at least one other page,
  no placeholders, and every PNG newer than its HTML.
