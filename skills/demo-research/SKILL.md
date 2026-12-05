---
name: demo-research
description: Demo MK I phase 2. Deep research on the client brand and domain (logo, palette, typography, imagery, navigation, page patterns, real copy, login area, campaigns and audiences), steered by the brief's Overview. Produces research/ (RESEARCH.md, brand.json, sitemap.md, content/, assets/ with a source log).
---

# Phase 2: Research (deep)

`$HARNESS` = `<this skill dir>/../..`. Rules: `$HARNESS/rules/research.md`.

## Steps

1. Read `$DEMO/brief.md`. Pull out the **steering**: the pages and topics the Overview names, the custom content
   types (and their example URLs), and the Optimization use cases.
2. **Fan out** the `researcher` agent (`$HARNESS/agents/researcher.md`) in parallel, one per area. Give each one
   the brand, the domain, the steering lines and its output paths:
   - `identity`: logo, palette, type, shapes and imagery, with computed styles from the browser. Writes `research/brand.json` and the assets.
   - `structure`: nav, footer, sitemap, page patterns, login. Writes `research/sitemap.md` and `research/screens/`.
   - `content`: copy for Home plus the pages the brief and patterns call for. Writes `research/content/<page>.md`.
   - `segments`: campaigns, audiences, high-value categories and the account area. Writes `research/segments.md`.
   - One more agent per custom content type that has an example URL: its fields, a sample record and the layout.
     Writes `research/content/types/<type>.md`.
3. **Merge** into `research/RESEARCH.md` (template: `$HARNESS/templates/RESEARCH.md`). Settle conflicts (two
   palettes, two logos) by choosing what the homepage uses today.
4. **Assets:** make sure the logo (and a knockout version), the favicon, one hero image per scenario, and the
   images for each planned page are in `research/assets/`, each logged in `SOURCES.md`. Use the fallbacks from the
   rules if the site blocks downloads.

## Exit check

- `research/brand.json` has colors, fonts (with substitutes), radius and logo paths that exist.
- `research/RESEARCH.md` answers: voice, key pages, login (yes/no) and four Optimization ideas.
- `research/content/home.md` exists, and every asset is listed in `SOURCES.md`.
