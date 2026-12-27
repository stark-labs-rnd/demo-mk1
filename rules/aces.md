# Rules: building on ACES

The demo is an ACES project. `$DEMO/AGENTS.md`, written by ACES for its own version, is the authority on the
framework's APIs and conventions. Read it after scaffolding. This file adds the harness's choices on top, and
`rules/implementation.md` decides how the harness builds (structure, RSC/SSG/RCC, data fetching, clean code).

## Scaffold settings (from `harness.json`)

- Template `brand-site` (Brand Site; it was `marketing-website` before ACES 1.5), skin `none` (Unstyled),
  Optimization on, and `--no-demo-content`. The harness seeds its own content, so ACES's demo entries never show up
  in the client's space. Not `none`: the None template is plumbing only (no pages, components or UI) and is for apps,
  not marketing sites.
- Optimized at scaffold: Hero, Banner, Lockup. Add more with `pnpm exec aces component add-optimization <Name>`.
- App ID is the demo's slug.

## Component decisions, in order

1. **Reuse as is.** Hero, Banner, Lockup, Grid, Rich Text Section, Accordions, Testimonials, Quote, Image,
   Video, Header and Code Embed cover most marketing pages.
2. **Restyle:** tokens, then `data-surface`, then skin CSS (`src/styles/skin/` or `aces skin eject`), then the
   component's `ui.tsx`. Keep `index.tsx`, `server.tsx`, `client.tsx` and `services.ts` intact.
3. **Extend:** add fields or a variant option to an existing ACES component. Example: a `variant` select on Hero
   (`"Split" | "Full Bleed" | "Search"`) that `ui.tsx` switches on. Add the field to the content type
   (`scripts/demo/setup-models.mjs`), the GraphQL fragment (`services.ts`) and `ui.tsx`, then run
   `pnpm exec aces models export`.
4. **New component:** only for content ACES has no shape for (a store locator, a size-guide card grid, a
   pricing table). Use `pnpm exec aces component add "<Name>" --description "…" --optimization|--no-optimization`,
   then fill in the generated files the way `AGENTS.md` describes. Type acronyms in capitals (`"FAQ List"`): the
   title keeps them, the code names don't (`CfFaqList`).

Record every decision in `PLAN.md` → Components, with the source UI it copies (a page URL and its screenshot in `research/`).

## Implementation

Where code goes, server vs static vs client, data fetching, performance and clean code: `rules/implementation.md`.
It decides wherever ACES leaves a choice.

## Page types and custom content types

- Use `pnpm exec aces page add "<Name>" [--listing] [--path <segment>] [--body <pageBody|richText>]` for routed
  types (Recipes, Size Guides, Locations). Add the fields in `setup-models.mjs`, then build the detail page
  from the generated route.
- Never give a type an id Contentful's GraphQL API reserves (`location`, `asset`, `entry`, `query`, …): it breaks every
  query on the site. Remap to a specific id and keep the brand's display name and route (`serviceCentre` shown as
  "📄 Location" at `/locations`). List and how: `skills/demo-content-types/SKILL.md` → Type ids.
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

## New in ACES 1.6

- **Query on links.** Internal and External Links have an optional **Query** field (no leading `?`; `a=1&b=2`).
  `resolveLink()` appends it, so a CTA can open an app route with parameters (`/book?test=psa-test`) without a custom
  component or a hard-coded URL. Use it for demo deep links and UTM-style parameters in personalization beats.
- **Header and Banner follow the page's locale** (`lang` is passed to their fetch). No per-demo workaround needed.
- **Optimization keeps a visitor the site just created:** a 404 for the visitor is rechecked once after 1 s, so a
  profile made by a login, booking or location step doesn't lose its variant.
- **`aces doctor` proves the Experience API** with one real page event: 2xx ok, 404 `ERR_CONFIG_NOT_FOUND` means the
  connection isn't live yet (the environment phase re-saves it).

## Optimization degrades to the baseline

Since ACES 1.5, when the Experience API can't serve the environment (not connected to a data bucket, a connection
still going live, an outage), the root and optimized blocks render the baseline and log one warning instead of
failing the page. So a missing connection no longer shows as an error on the site: `aces doctor` fails its
**Experience API** check instead, and the QA gate fails on it. Fix the connection (environment phase), never the code.

## Never

- Edit generated registries (`src/libs/cf/registry/*`).
- Import the `@aces/cf` or `@aces/features` barrels from a `"use client"` file.
- Patch `node_modules/@aces-core/*`. Instead, write the finding and work around it in demo code, with a
  `// FINDINGS: <n>` comment.
- Leave ACES demo copy ("ACES Overview…") anywhere a viewer can see it.
