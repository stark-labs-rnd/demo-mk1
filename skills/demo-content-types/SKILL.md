---
name: demo-content-types
description: Demo MK I phase 8. Build the brief's custom content types into the ACES site - routed page types (aces page add), shared entry types, and external-system data mocked as an API with a reference field plus Contentful enrichment (like storage units from Hive or products from SFCC). Skip when the brief lists none.
---

# Phase 8: Custom content types

`$HARNESS` = `<this skill dir>/../..`. Rules: `$HARNESS/rules/aces.md` → Page types and custom content types.

## For each type in PLAN.md → Custom content types

**Page (routed)**, for example Recipes or Size Guides:
```bash
pnpm exec aces page add "<Name>" --listing [--path <segment>] [--body richText|<pageBody>]
```
Then add the structured fields in `setup-models.mjs`, query them in the generated route's services, and lay out
the detail page the way the brand does (`research/content/types/<type>.md` and screens). The view is a server
component in `src/libs/features/lib/<type-plural>/<type>-view/render.tsx`, used by both the route's `page.tsx` and
`preview.tsx`; the route files only fetch and compose (`rules/implementation.md`). When the view shows cf components
whose data its query already has (featured packages on a property), use the entry point with `render="ui"`
(`<CfPackageCards render="ui" {...data} />`) instead of fetching them again.

**Type ids:** Contentful's GraphQL API names each type after its id (first letter upper-cased), so an id that
matches one of its own types breaks every query on the site ("Unknown type Location"). Never use these ids:
`location`, `asset`, `entry`, `query`, `sys`, `json`, `dateTime`, `dimension`, `quality`, `hexColor`, `concept`,
`conceptScheme`, `taxonomyConcept`, `resourceLink`, `contentfulTag`, `contentfulMetadata`, the `image…` option
types, or anything ending in `Collection`, `LinkingCollections`, `Filter` or `Order`. The full list is
`GRAPHQL_RESERVED` in `scripts/demo/lib.mjs`; `upsertType` refuses them.

When the brief or plan names one (a "Location" page, an "Entry" form), **remap it yourself, don't stop to ask**:
- Pick the next most specific id for what it is: `serviceCentre`, `storeLocation`, `clinic`, `branch`
  (Location); `entryForm` (Entry). For a routed page, run `aces page add` with that name (its id is the camel-cased
  name) and keep the brand's word in the URL: `aces page add "Service Centre" --listing --path locations`.
- Keep the editor-facing name the brand uses: set the type's display name back to it in `setup-models.mjs`
  (`📄 Location`), so editors never see the internal id.
- Note the remap in `PLAN.md` → Custom content types (id, display name, route).

**Shared** (FAQs, features, amenities): use `upsertType` in `setup-models.mjs` with the 🌐 prefix in the name (the
prefix also files it in the Global sidebar folder: `rules/content.md` → Entry views),
reference it from components or pages, and render it where the plan says.

**External system** (inventory, stores, products owned by another system):
1. Build mock data in `src/libs/mock-<system>/data.ts` from realistic records (from research), typed. Add a
   `src/app/api/mock/<system>/route.ts` (list) and `[id]/route.ts` (one record), so the demo can show "the data
   comes from <system>".
2. Model the Contentful side as **enrichment only**: `externalId` (Symbol, with the mock's IDs as a validation or
   help text) plus the marketing fields (amenities, deals, FAQs, a body).
3. The detail route merges the mock record and the Contentful entry by `externalId`. When a record has no entry,
   fall back to a "Default" entry if the plan calls for one.
4. Optional: a picker app for the field. It's a stretch goal; note it in `FINDINGS.md` if you skip it.

Then run `pnpm exec aces models export && pnpm exec aces sync && pnpm build`.

## Exit check

The listing and detail routes render with a test entry, and external records render with and without enrichment.
