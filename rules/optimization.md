# Rules: Optimization scenarios

ACES resolves variants **on the server, in the first HTML**, using the visitor's Optimization profile (the
`ctfl-opt-aid` cookie). The harness changes the *profile*, then reloads, and the server renders the matching
variant. Never swap variants on the client.

Everything is driven by **`demo/scenario.json`**. It is read by `seed-optimization.mjs` (Contentful), the
Demo panel and login page (UI), the fake social and email pages (links), and `qa/optimization.spec.ts` (checks).

## Which scenarios

- If the brief has `## Personalization/Optimization`, it decides. Map each use case onto the scenario kinds
  below (including `location` for geolocation). Only a use case none of them covers needs a new kind.
- Otherwise, use the **default playbook, in priority order**. Experience priority on a shared baseline is
  persona, then campaign, then intent: the first match wins, and `nt_experiences` is ordered that way.

| # | Kind | Audience rule | Trigger in the demo | Personalizes |
|---|---|---|---|---|
| 1 | `persona` | trait `<key> = <value>` (identify) | `/login`: pick a fake user. Without a login, a Demo panel persona switch | Home hero, plus one more Home section or another page |
| 2 | `intent` | page view, path `contains` (or `equal`) `/<category>`, count ≥ 1 | Visit the category page, then go back to Home | Home hero or a section that points back to that category |
| 3 | `outbound` | page event, `utm_campaign = <slug>` | `/demo/social.html` and `/demo/email.html` link to `/?utm_source=…&utm_medium=…&utm_campaign=<slug>` | Home hero matches the campaign creative |
| 4 | `abtest` | none (all visitors), `nt_experiment`, 50/50 | Any visitor. Reset visitor to re-roll | Bottom-of-Home CTA banner: "Contact us" vs "Learn more" |
| — | `location` (when the brief asks for geolocation; usually in place of `persona`) | location `region` is one of the values, OR'd (see Geolocation) | Demo panel or command center → **Visitor location** → a place | What the brief names: Home hero, local services, news, nav |

The baseline is what every visitor sees when no audience matches. The preview panel's **Reset Profile** (Draft Mode)
and the Demo panel's **Reset visitor** (live site) return to it. No "All Visitors" audience is needed.

Pick **real** scenarios from the research: a current campaign, a high-value category, and a real customer type
(member tier, B2B buyer, owner of product X). Never ship placeholder names.

## Persona and fake login

- The brand has a login (research → `RESEARCH.md` → Login): build `/login` with 2–3 persona cards (name, avatar
  illustration, a one-line description, traits). Choosing one calls `POST /api/demo/visitor` with
  `{ action: "login", persona }`. The route sends an **identify** event with the traits to the Experience API for
  the current visitor, sets the `ctfl-opt-aid` and `demo-persona` cookies, and the page reloads. The Demo panel
  shows who's signed in and has **Log out** (which resets the visitor). If the brand's header shows a signed-in
  name, add that too (see `demo-optimization`).
- Logging in as a persona with an existing anonymous profile keeps that profile's earlier matches (a campaign, an
  intent). For a clean persona story, **Reset visitor** first.
- No login on the brand's site: there's no `/login` page. The Demo panel's persona switch does the same identify.
- Persona data, including a short profile overview the presenter can read out, lives only in `scenario.json`.

## Geolocation

- **Set-up:** `aces.config.ts` → `features.optimization.location: "profile"`, so the Experience API never geolocates
  the server. "profile" mode means **the site must supply the location**, from two sources:
  - **The visitor's real location, automatically.** Apply `$HARNESS/rules/reference/real-geolocation.patch` (ACES
    1.6.0 `src/proxy.ts`, unchanged since 1.5.0; the template `demo/geo.ts` is already in place). Before the first render, each new visitor
    is located once: from the host's IP headers on Vercel (`x-vercel-ip-*`, US states mapped to names such as
    "New Jersey"), or locally by letting the Experience API geolocate the dev machine's IP. The `aces-geo` cookie
    (= the visitor id) marks it done. So a presenter inside the audience sees the variant straight away, with no
    clicks. Without this, every visitor got the baseline until they used the switch (ASPCA finding 19).
  - **The Demo panel's location switch**, which overrides the real one: `POST /api/demo/visitor`
    `{ action: "location", location: "<key>" }` → `setVisitorLocation` (visitor.ts) sends a page event with
    `context.location` and `options.location`, sets `ctfl-opt-aid` and `demo-location`, and the page reloads. While
    `demo-location` is set, the proxy leaves the location alone.
  - **Reset visitor** clears `demo-location` and `aces-geo`, so the next page view goes back to the real location.
    To show the baseline from inside the audience, pick the outside place (e.g. Chicago for an NYC audience).
- **Places:** `scenario.json` → `locations`: every place inside the audience (one per OR'd value) plus one outside,
  each with `inAudience: true|false`. The Demo panel and `/command-center` list them; `qa/optimization.spec.ts`
  checks each one matches (or doesn't), that a fresh visitor is geolocated on the first page view, and pins the
  outside place for the baseline test (the real location would otherwise depend on where QA runs). The outside
  place is required.
- **Rule shape: ONE location key, one condition per value, OR'd.** "NYC tri-state" means
  `any[ region = New York, region = New Jersey, region = Connecticut ]`. In `scenario.json`:
  `"audience": { "locations": { "key": "region", "values": ["New York", "New Jersey", "Connecticut"] } }`
  (`seed-optimization.mjs` builds the `any` list). **Don't add country or city conditions** to each branch unless the
  brief names them: stacking keys was wrong in the ASPCA build and had to be redone by hand.
- **AND vs OR wording:** briefs say "AND" loosely ("NY and NJ and CT"). Combining places is OR. If the brief's wording
  could mean either (all conditions at once vs any of the places), ask when attended; unattended, use OR and write
  the assumption in `PLAN.md`.
- **Scenario:** `kind: "location"`, `trigger: { how, location: "<key of a place inside>" }`, `expect` as usual. The
  command center gives it location buttons (no trigger link).

## Rule JSON (`nt_audience.nt_rules`)

`nt_rules = { any: [ { all: [condition, …] }, … ] }`. The shapes below have been checked against the Experience API:

```js
// trait (identify)
{ type: "identify", count: "1", key: "<trait>", operator: "equal", value: "<value>", conditions: [] }
// page path (count = how many matching views)
{ type: "page", count: "1", key: "", value: "", operator: "greaterThanInclusive",
  conditions: [{ key: { id: "context_page_path", key: "context_page_path", value: "context_page_path", label: "Path",
                        useOnce: true, category: { name: "path", label: "Path", type: "string" } },
                 operator: "contains", value: "/<category>" }] }
// UTM campaign (page event)
{ type: "page", count: "1", key: "", value: "", operator: "greaterThanInclusive",
  conditions: [{ key: { id: "context_campaign_name", key: "context_campaign_name", value: "context_campaign_name",
                        label: "Campaign Name", useOnce: true,
                        category: { name: "utm_parameter", label: "UTM Parameter", type: "string" } },
                 operator: "equal", value: "<slug>" }] }
// location (needs features.optimization.location: "profile" and a site-provided location). One per value, each in
// its own `all` branch, OR'd by `any` (see Geolocation)
{ type: "location", count: "1", key: "region", operator: "equal", value: "New Jersey", conditions: [] }
```

`key.value` must not be `""` inside `conditions` (the API rejects it).

## Experiences (`nt_experience`)

- Personalization: `nt_type: "nt_personalization"`, `nt_config = { traffic: 1, distribution: [0, 1], components:
  [{ type: "EntryReplacement", baseline: { id }, variants: [{ id, hidden: false }] }] }`, with `nt_audience` and
  `nt_variants`.
- A/B test: `nt_type: "nt_experiment"`, `distribution: [0.5, 0.5]`, and no `nt_audience` (all visitors).
- Variants may be another content type, but they're usually the same one. Give each variant its own
  `internalTitle`, `"<Component> | <Page> | <Scenario>"`.
- Attach experiences to the baseline's `nt_experiences` field in priority order, then publish the baseline.
- **The experience and the baseline must both be published**: the live site reads the Delivery API.

## Dynamic Tags

Use at least one where it reads naturally: the persona's first name in the persona hero, or a location. It's an
`nt_mergetag` entry (`nt_mergetag_id` like `traits.firstName`, with a fallback), embedded inline in a rich-text
headline. If the component's headline is plain text, add a rich-text headline field for that variant.

## Verify

`qa/optimization.spec.ts` runs each scenario: reset, trigger, reload Home, then expect the variant's headline
text. The A/B test check only confirms that one of the two banner texts renders.


## Preview panel (Live Preview)

**Ids:** an audience's `nt_audience_id` and an experience's `nt_experience_id` are the entry's own id, as the
Personalization app creates them (`seed-optimization.mjs` does this). The panel lists audiences by `nt_audience_id`
but groups experiences by the linked audience entry's `sys.id`; any other id puts every experience under
"All Visitors", even though personalization still works on the site. `qa/preview.spec.ts` checks it.


The Contentful Personalization preview panel (the audience and variant switcher, `<ctfl-opt-preview-panel>`) is part of
every demo, **in Draft Mode and on the live site** (Mike's rule: presenters switch audiences on the deployed site with
it). ACES mounts it only in Draft Mode, which is what Contentful Live Preview opens. That is by design: ACES is a
production framework, and a production site has no business showing an audience switcher to visitors. Putting it on the
live site is a **harness decision for demos**, so the harness owns the change, not ACES.

- Keep `aces.config.ts` → `features.optimization.previewPanel: true`.
- It must work in **both** Live Preview environments: "ACES Live Preview" (local dev) and "Production (Vercel)" once the
  demo is deployed. `qa/preview.spec.ts` asserts it attaches; run it against production too
  (`DEMO_BASE_URL=<production url> pnpm exec playwright test -c qa/playwright.config.ts qa/preview.spec.ts`).
- **On the live site too.** Mounting the panel isn't enough: live variants resolve on the server, and the panel's
  overrides live only in the browser (`__ctfl_opt_preview_overrides__`), so toggling an audience changes nothing. Apply
  the harness patch in the scaffold phase:
  `git apply $HARNESS/rules/reference/live-preview-panel.patch` (made against ACES 1.5.0's `src/libs/features/lib/optimization`, which 1.6.0 left as is;
  if it doesn't apply, port it by hand). It mounts `LivePreviewPanel` + a bridge in the live root (`root.tsx`,
  `live-panel-bridge.tsx`, `preview-overrides.ts`) that mirrors the overrides into the `aces-opt-preview-overrides`
  cookie and refreshes; `OptimizedBlock` (server) and `useOptimizedNested` render the overridden variant; Reset visitor
  clears the cookie. Its code is marked `Demo MK I: live preview panel`. It is **not** a finding: don't log it in
  `FINDINGS.md` (only log something if the patch fails to apply or breaks). `qa/preview.spec.ts` checks the panel
  attaches on the live site and that an override changes the server HTML.
