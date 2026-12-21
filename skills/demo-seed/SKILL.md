---
name: demo-seed
description: Demo MK I phase 9. Seed the Contentful space with the demo content from research - assets uploaded as bytes, the Apps entry (logo, nav, footer), Home and every planned page, custom-type entries, segment-aligned content, and the authoring-story entries - with idempotent scripts/demo/seed-content.mjs.
---

# Phase 9: Seed content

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
   Order doesn't matter: the calls plan the entries and `await flush()` at the end applies them together
   (`rules/content.md` → Seed writes), so a button can link to a page the script creates further down.
2. Check it first: `pnpm demo:seed --dry-run` (reads only, writes nothing). Fix **everything** it lists in one go,
   then dry-run again until it reports 0 problems.
3. Run it: `pnpm demo:seed`. Run it a **second time** too, to prove it's idempotent: the second run must report
   nothing written ("0 new", every entry unchanged).
   - After a later fix (copy, a footer link, an image), just run it again: only the changed entries are written.
4. Update `qa/pages.json` with every seeded route.
5. Load each page at `pnpm dev`. No skeletons, no `{{…}}`, real images.

## Exit check

`pnpm qa -- --grep renders` passes for every page in `qa/pages.json` (with the site running), and the second
seed run wrote nothing. The render check stops after 3 failures (they share a cause): fix that cause, then re-run.
`QA_MAX_FAILURES=0` runs every page when you need the full list.
