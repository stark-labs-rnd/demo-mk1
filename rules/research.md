# Rules: brand research

Research is what makes the demo feel like *theirs*. Spend real effort here. Run the `researcher` agent in
parallel, one per area, and merge the results into `$DEMO/research/`.

## Areas (one researcher each)

1. **Identity:** logo (SVG preferred; also a knockout/white version), favicon, palette (primary, secondary,
   neutrals, text, link), type (families, weights, the scale used in the H1, H2 and body), radii, button shapes,
   imagery style.
2. **Structure:** primary nav, footer columns, utility links, sitemap of the top ~25 pages, page patterns (hero
   types, card grids, banners, FAQs), and whether there's a **login or account area** (what it's called, and what
   a logged-in user sees).
3. **Content:** real copy for Home and the 4–8 pages in `PLAN.md`: headlines, subheads, CTAs, product and service
   categories, proof points, FAQs. Keep the brand's voice.
4. **Campaigns and segments:** current promotions, seasonal campaigns, audiences the brand speaks to (personas,
   member tiers, B2B and B2C), and the highest-value category pages. This feeds the Optimization scenarios.
5. **Overview steering:** whatever the brief's Overview asks to look at. For example, a specific PDP, the migration
   pain points, or a competitor.

## Outputs

```
research/
├── RESEARCH.md        summary: who they are, voice, key pages, login yes/no, campaign ideas, sources
├── brand.json         tokens (see templates/RESEARCH.md for the shape)
├── sitemap.md         nav + page list with URLs, marked "in demo" / "not in demo"
├── content/<page>.md  copy per page, with source URLs
├── screens/           full-page screenshots of the pages the demo copies (reference only, git-ignored if large)
└── assets/
    ├── SOURCES.md     one line per file: file → source URL → license/basis
    └── …              logo, imagery
```

## Fetching

- Use WebFetch / WebSearch for pages and the browser tools for screenshots and computed styles. Computed styles
  are the most reliable source of colors, fonts and sizes.
- **Bot protection** (403, a challenge page, empty HTML): try the browser, then search results, social profiles,
  press kits and app-store listings. If you still can't get through, use licensed stock (Unsplash, Pexels) and
  generated SVGs for logos and illustrations, and say so in `SOURCES.md`.
- Respect robots and rate limits: a few dozen requests, not a crawl.

## Assets and licensing

- Use the brand's own logo and marketing imagery, for a private sales demo of the brand's own site. Log every
  one in `SOURCES.md`.
- **Never use photos of real, identifiable people as personas.** Persona avatars are illustrations, initials or
  licensed stock.
- Licensed fonts (Typekit or commercial) become the closest free Google Font. Record the mapping in `brand.json` →
  `fonts[].substitute`.
- Resize anything over 2500px wide before upload. Prefer WebP or JPEG for photos and SVG for logos.

## Content rules

- Rewrite lightly. Keep the brand's voice and facts, drop anything time-sensitive that would look stale (dates,
  prices), and never invent claims about the brand (awards, numbers) that aren't on their site.
- Fictional people only: personas, authors, testimonials. Mark testimonial names as illustrative in the run sheet.
- Fake channel pages (social post, email) must carry a visible "Demo mock-up" note, and no real platform logos
  beyond a generic icon.
