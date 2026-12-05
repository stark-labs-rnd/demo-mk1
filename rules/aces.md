# Rules: building on ACES

The demo is an ACES project. `$DEMO/AGENTS.md`, written by ACES for its own version, is the authority on code
conventions. Read it after scaffolding. This file adds the harness's choices on top.

## Scaffold settings (from `harness.json`)

- Template `marketing-website`, skin `none` (Unstyled), Optimization on, and `--no-demo-content`. The harness
  seeds its own content, so ACES's demo entries never show up in the client's space.
- Optimized at scaffold: Hero, Banner, Lockup. Add more with `pnpm exec aces component add-optimization <Name>`.
- App ID is the demo's slug.

## Component decisions, in order

1. **Reuse as is.** Hero, Banner, Lockup, Grid, Rich Text Section, Accordions, Testimonials, Quote, Image,
   Video, Header and Code Embed cover most marketing pages.
2. **Restyle:** tokens, then `data-surface`, then skin CSS (`src/styles/skin/` or `aces skin eject`), then the
   component's `render.tsx`. Keep `services.ts`, `index.tsx` and `client.tsx` intact.
3. **Extend:** add fields or a variant option to an existing ACES component. Example: a `variant` select on Hero
   (`"Split" | "Full Bleed" | "Search"`) that `render.tsx` switches on. Add the field to the content type
   (`scripts/demo/setup-models.mjs`), the GraphQL fragment (`services.ts`) and `render.tsx`, then run
   `pnpm exec aces models export`.
4. **New component:** only for content ACES has no shape for (a store locator, a size-guide card grid, a
   pricing table). Use `pnpm exec aces component add "<Name>" --description "…" --optimization|--no-optimization`,
   then fill in the generated files the way `AGENTS.md` describes.

Record every decision in `PLAN.md` → Components, with the source UI it copies (a page URL and its screenshot in `research/`).

## Performance: server components first

Visitors should get HTML, not JavaScript. A demo that "loads like a client app" (content popping in, fonts
swapping) looks broken in front of a customer.

- **Content components are server components.** A cf component's `render.tsx`, detail views, cards, listings,
  headers and footers have **no `"use client"`**. They render on the server (index.tsx / page.tsx) and Live Preview
  reuses them inside the client wrapper (`client.tsx`, `preview.tsx`), so they must not use hooks or handlers.
- **Client only for interaction,** and then as a small island: a menu button, a drawer, a sign-in card. Prefer
  plain HTML first: a form that submits with GET (the Booking Bar posts `?destination=` and the route redirects)
  needs no JavaScript at all. A deliberate exception gets a `// client: <reason>` comment.
- **The largest image above the fold loads first:** pass `priority` to the hero image and the header logo
  (`Image`, `ImageFill`, `CfImage`, `Logo`; ACES 1.3+). Everything below the fold stays lazy.
- **Fonts:** use variable Google fonts without weight lists (one file per family), and `display: "block"` for the
  heading and display faces so headlines paint once in the right font; body text can `swap`.
- **The gate checks it:** `rsc` fails on any `"use client"` file the demo added that has no hooks, handlers or
  browser APIs. Verify a load with a throttled filmstrip if anything looks like it pops in.

## Page types and custom content types

- Use `pnpm exec aces page add "<Name>" [--listing] [--path <segment>] [--body <pageBody|richText>]` for routed
  types (Recipes, Size Guides, Locations). Add the fields in `setup-models.mjs`, then build the detail page
  from the generated route.
- Use a 🌐 shared entry type (not routed) for things reused across pages: FAQs, features, amenities. Create it in
  `setup-models.mjs` with `upsertType`, and link to it from components.
- **External system data** (inventory, products, stores from Hive, SFCC and the like) is never copied into Contentful:
  - Mock the system: `src/app/api/mock/<system>/…` serves JSON from `src/libs/mock-<system>/data.ts`.
  - Contentful stores only a reference field (`externalId`) plus the marketing enrichment.
  - The page merges the two at render time.
  - Optionally, add a default entry that fills gaps, as CubeSmart's "Default" facility did.

## Every content type follows ACES Layered Content Modeling

Read the section in `AGENTS.md`. In short: an `internalTitle` on everything, presentation fields as small
selects, references for anything reused, and rich text only where editors genuinely write prose or need
Dynamic Tags.

## After any model change

```bash
node scripts/demo/setup-models.mjs   # idempotent
pnpm exec aces models export         # contentful/models.json matches the space
pnpm exec aces sync                  # registries + page body rules
pnpm exec aces sync --contentful     # push page body rules + Live Preview URLs
```

## Never

- Edit generated registries (`src/libs/cf/registry/*`).
- Import the `@aces/cf` or `@aces/features` barrels from a `"use client"` file.
- Patch `node_modules/@aces-core/*`. Instead, write the finding and work around it in demo code, with a
  `// FINDINGS: <n>` comment.
- Leave ACES demo copy ("ACES Overview…") anywhere a viewer can see it.
