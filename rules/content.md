# Rules: content model and seeding

All Contentful writes go through the demo's own `scripts/demo/*.mjs`, built on `scripts/demo/lib.mjs`, which is
copied from the harness. The demo owns these scripts, so they still work after the harness is gone.

## Principles

- **Idempotent:** every script can run again. `upsertType`, `upsertEntry` and `upsertAsset` create the thing or
  update it in place.
- **Deterministic IDs:** `stableId("<contentType>:<key>")` (salted with `DEMO_SLUG`). Never depend on the random
  IDs Contentful generates.
- **Never delete what you didn't create.** `reset.mjs` only touches IDs from `stableId`, plus the experiments it
  created. To retire an entry, archive it (reversible).
- **Assets as bytes:** brand CDNs often block Contentful's URL fetcher, so download first and upload with
  `upsertAsset` (upload API → process → publish).
- **Seed writes are planned, checked, then applied** (`lib.mjs` → Seed plan). `upsertEntry`, `patchEntry`,
  `upsertAsset` (and `image`, `button`, `page`…) record the entry and return its id at once; `await flush()` at the
  end of the script (or any direct `cma()` call) checks the whole batch against the content model, skips entries
  already identical in Contentful, writes the rest a few at a time and publishes them last. So order doesn't matter:
  link to a page before the script creates it. Don't hand-roll `cma("PUT")` writes for seed content: they split the
  batch and skip the check.
- **Check before writing:** `pnpm demo:seed --dry-run` reads only. It lists **every** problem at once (allowed values,
  unique titles, required fields, unknown fields, missing or wrong-type link targets, rich-text nodes, list sizes and
  formats) and what a run would create, update or leave alone. `--verbose` names each entry it would write and the
  fields that changed, which also shows content edited in Contentful by hand (a re-seed would undo it). `--force`
  rewrites and republishes every entry, unchanged or not.
- **Re-running is cheap:** only changed entries are written, so after a copy fix just run the seed again. No
  partial-seed flags needed.
- **One locale (`en-US`)** unless the brief asks for more. Translations go through the same calls:
  `upsertEntry(type, key, fields, { locale: "fr-CA" })` or `patchEntry(id, fields, { locale: "fr-CA" })`. A merge keeps
  the entry's other locales.
- **Rate limits:** `lib.mjs` spaces requests under the CMA limit (`CMA_RPS`, default 8/s) and retries 429s.

## Scripts in the demo

| Script | Does |
|---|---|
| `scripts/demo/setup-models.mjs` | Fields on ACES types + new types (`upsertType`), editor widgets |
| `scripts/demo/seed-content.mjs` | Assets, the Apps entry (logo, nav, footer), pages and their components, custom-type entries |
| `scripts/demo/seed-optimization.mjs` | Audiences, variants, experiences and the A/B test from `demo/scenario.json`; attaches them to baselines |
| `scripts/demo/setup-views.mjs` | The entry-list sidebar folders (see below). `setup-models` and `seed-optimization` run it at the end too |
| `scripts/demo/reset.mjs` | Puts the demo back to its starting state (see below) |

Run them with `node --env-file=.env.local scripts/demo/<name>.mjs`. `lib.mjs` reads the space from
`.env.local` and the management token from `CONTENTFUL_MANAGEMENT_TOKEN` or `NEXT_CF_MANAGEMENT_TOKEN`.

## Entry views

Every demo space gets the same sidebar in the Content tab, built from the type names (ACES prefixes them), one
view per type titled with its name, A–Z:

| Folder | Types |
|---|---|
| Global | 🌐 (Apps, Image, Internal/External Link, Metadata, Person, Quote, Video, shared custom types) |
| Page Types | 📄 (Page, Article, PDF Document, routed custom types) |
| Optimization | `nt_audience`, `nt_mergetag`, `nt_experience` (Audience, Dynamic Tag, Optimization) |
| Components | 🔷 |

Columns: a one-type view never shows Content Type (the folder already says it). Every view shows Name, Updated,
Author and Status, and page types add Slug, with Specialty Page before it on 📄 Page. Contentful keys these columns by
each field's internal id (`ladl`), so the script reads the types untransformed to find them.

So **name every new type with its prefix** (`upsertType("faq", { name: "🌐 FAQ" })`), or it gets no view. Contentful's
own Views and Status folders stay. A view an editor changed (columns without Content Type, sort) or gave its own filter is kept; views for
deleted types go. Check without writing: `pnpm demo:views --dry-run`.

## What to seed

- **Apps entry** (ACES's site shell): logo, header nav matching the brand's top nav, footer columns, socials,
  copyright.
- **Home:** hero (the persona, campaign and intent baseline), 3–6 brand sections, and the bottom CTA banner
  (A/B baseline).
- **Pages for each scenario:**
  - the high-intent destination page (and 2–3 related articles or detail pages, if they make sense)
  - the campaign landing target
  - an account or "for members" page, if there's a login
- **Custom content types:** 3–10 realistic entries each, with listing and detail pages working.
- **The authoring story** (for the Live Preview part of the demo):
  - The **edit target** is a published component on Home with copy that's easy to change live.
  - The **build-it-live draft** is a component saved as a draft, *not* on Home, with its image and layout set and
    its copy blank or minimal. The presenter adds it with "Add existing content" and fills it in.
  - `reset.mjs` restores both.

## reset.mjs must

1. Restore the edit target's baseline copy and republish it.
2. Put the build-it-live draft back to draft (unpublish, then overwrite its fields), and take it off Home.
3. Delete experiments and variants created in the UI during the demo, but only those that are not in `scenario.json` and
   are attached to the seeded baselines. List them first and print what it removed.
4. Cancel any pending **scheduled actions** on demo entries, so no scheduled unpublish fires after the call.
5. Print the visitor reset step: open any page and press **Reset visitor** in the Demo panel.

## Rich text

Use the `doc()`, `para()`, `heading()` and `bullets()` helpers. Inline embeds are `{ tag: <mergetagId> }` (Dynamic
Tag), `{ entry: <id> }` (an inline Button or Hyperlink), and `{ b: "bold" }` / `{ i: "italic" }`.
