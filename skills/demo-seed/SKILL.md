---
name: demo-seed
description: Demo MK I phase 8. Seed the Contentful space with the demo content from research - assets uploaded as bytes, the Apps entry (logo, nav, footer), Home and every planned page, custom-type entries, segment-aligned content, and the authoring-story entries - with idempotent scripts/demo/seed-content.mjs.
---

# Phase 8: Seed content

`$HARNESS` = `<this skill dir>/../..`. Rules: `$HARNESS/rules/content.md`.

## Steps

1. Fill in the DATA section of `scripts/demo/seed-content.mjs` from `research/content/*.md` and `research/assets/`.
   Use the building blocks it provides (`image`, `link`, `button`, `hyperlink`, `page`), and keep keys stable and
   readable (`"hero:home"`, `"banner:home-cta"`). `scenario.json` refers to them.
   - **Home:** baseline hero, the brand's sections, then the CTA banner (the A/B baseline) at the bottom.
   - **Scenario pages:**
     - the intent page, with 2–3 related entries behind it
     - the campaign target
     - the account page, if there's a login
   - **Custom types:** 3–10 entries each.
   - **Apps entry:** logo, knockout logo, main nav matching the brand's, a **Log in** button in the secondary nav (if
     there's a login), footer columns, copyright with "Demo site".
   - **Authoring story:** the build-it-live draft (`{ publish: false }`).
2. Run it: `pnpm demo:seed`. Run it a **second time** too, to prove it's idempotent (no duplicates, no errors).
3. Update `qa/pages.json` with every seeded route.
4. Load each page at `pnpm dev`. No skeletons, no `{{…}}`, real images.

## Exit check

`pnpm qa -- --grep renders` passes for every page in `qa/pages.json` (with the site running), and the second
seed run created nothing new.
