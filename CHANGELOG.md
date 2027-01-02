# Changelog

## 0.3.0 (2027-01-02)

**Comp with the plan.** The plan is the spec of what gets built, and it now comes with a high-level comp of Home and
the most important other page. They are approved together: attended runs ask "approve or keep planning" with the
comp images beside the plan; unattended runs note "Plan and comp auto-approved (unattended run)" and keep the comp
for review.

- **`demo-plan` step 7, Comp:** pick Home plus the key page (usually the main scenario's destination), draw each from
  `templates/comp/page.html` as `$DEMO/comp/<page>.html` with the sections in PLAN.md's order, real copy from
  `research/content/`, images from `research/assets/`, and the logo. Layout, hierarchy, brand and copy only.
- **`templates/comp/page.html`** (new): plain HTML and CSS, no framework, reading the brand from `comp/brand.css`.
  One block per section type (header, hero, banner, lockup, card grid, listing, footer), each labelled
  `data-section`, with `data-surface` bands and a 390px layout.
- **`bin/comp.mjs`** (new): writes `comp/brand.css` from `research/brand.json` (colour, font, type, radius, button and
  logo tokens, plus Google Fonts for the substitutes), checks the pages (`home.html` plus one more, no `{{…}}` left,
  every local image present, a `comp:why`), renders `comp/<page>-1440.png` and `-390.png` (full page) with Playwright's
  CLI at `harness.json` → `comp.playwright` (1.66.1, through npx; installs Chromium if missing, falls back to headless
  Chrome, `CHROME=<path>` to choose one), and writes `comp/comp.json`. Exit 0 ok, 1 invalid, 2 render failed.
  `--check` is the Plan exit check: pages valid and every PNG newer than its HTML. No network except fonts.
- **Plan exit check** (`HARNESS.md`, `demo-plan`): `PLAN.md` has a `## Comp` (pages, why, image paths) and
  `bin/comp.mjs --check` passes. `templates/PLAN.md` gets the `## Comp` section.
- **Brand review** (`agents/qa.md`, `rules/brand.md`): a new row, "matches the approved comp (layout and hierarchy)",
  compares the built Home and key page with the comp.
- **`harness.json`:** version 0.3.0, `comp` (the Playwright pin and widths), `outputs.plan` includes `comp/`, and the
  Google Fonts hosts in `requires.network`.
- **Tests:** `pnpm test` (`node --test test/`, no dependencies) covers `comp.mjs` validation and `brand.css`.


## 0.3.0 (2026-12-27)

- **ACES 1.6.0.** Framework pin `create-aces-app@1.6.0` (template `brand-site`, skin `none`, as before). New in 1.6.0:
  an optional **Query** field on Internal and External Links (a CTA can deep-link with parameters, e.g.
  `/book?test=psa-test`), Header and Banner render in the page's locale, Optimization rechecks a 404 visitor once
  before dropping it, and `aces doctor` proves the Experience API with one real page event. Both harness patches
  (`real-geolocation.patch` on `src/proxy.ts`, `live-preview-panel.patch`) still apply: the files they touch didn't
  change. `rules/aces.md` and `rules/optimization.md` say so.

From the LifeLabs findings review with Mike:

- **Known issues first** (`rules/known-issues.md`, new): problems earlier builds solved, with the cause and the fix
  that worked. `HARNESS.md` (When something fails), `new-demo`, `demo-qa` and `demo-environment` say to search it
  before debugging; new ones go in `FINDINGS.md` as "Known issue:" entries so they can be added.
- **Experience API probe** (7): `bin/environment.mjs` sends one real page event after connecting. If the API still
  answers 404 `ERR_CONFIG_NOT_FOUND`, it re-saves the same connection once (no move) and probes again; the result is
  in `--json` as `experienceApi` / `resavedConnection`. `--skip-probe` skips it.
- **Live preview panel is a harness decision** (1): ACES mounts the panel for Draft Mode only, by design. The patch
  stays in the scaffold, its code markers read `Demo MK I: live preview panel`, and it is no longer logged as a
  Framework finding.
- **Entry views send `roles: []`** (3): the CMA now rejects `null` (422). Views read back with `null` are fixed too.
- **Reserved content type ids** (5): the content-types skill and `rules/aces.md` list them and say to remap to a
  specific id, keeping the brand's display name and route (`serviceCentre` shown as "📄 Location" at `/locations`).
  `checkTypeId` suggests next-best ids, and `syncEntryViews` refuses a space holding one, which catches types made by
  `aces page add`.
- **Lint ignores Playwright output** (6): `apply-templates.mjs` adds `qa/playwright-report/**` and
  `qa/test-results/**` to the demo's ESLint `globalIgnores`.
- **`gate.mjs --only` keeps the report** (11): it merges the re-run checks into `qa/report.md`, keeping the other
  rows, their failure details and the qa agent's Brand review.
- **Production Live Preview is never duplicated** (12): `deploy.mjs` leaves "Production (Vercel)" alone when it
  matches, and otherwise replaces it with exactly one new environment (`contentType`-only configurations). A PUT
  appended a copy of every type instead of replacing the list, so the harness no longer PUTs it.

From the LifeLabs build's timing review (seeding was the heaviest phase: 9 full seed runs, about 28 minutes):

- **Seed writes are planned, checked, then applied** (`templates/scripts/demo/lib.mjs` → Seed plan).
  `upsertEntry` / `patchEntry` / `upsertAsset` record the entry and return its id at once; `flush()` (end of the
  script, before any direct `cma()` call, and on exit) applies the batch:
  - **Checks the whole batch before writing anything** and lists every problem together: allowed values, unique
    fields (against the space too), required fields, unknown fields, missing or wrong-type link targets, rich-text
    node types, list sizes, ranges and formats. LifeLabs found four of these one 2–3 minute run at a time.
  - **Skips entries already identical in Contentful**, so a re-run writes only what changed (LifeLabs: 238 of 240
    unchanged, checked in 7 seconds). No partial-seed flags needed.
  - **Writes a few at a time and publishes last**, spaced under the CMA rate limit (`CMA_RPS`, default 8/s). Order no
    longer matters: a link can point at a page created further down the script.
  - `--dry-run` (or `DEMO_SEED_DRY=1`) checks and reports what would be created, updated or left alone; `--verbose`
    names each entry written and the fields that changed (it also exposes hand edits a re-seed would undo); `--force`
    rewrites everything. Tested in a copy of the LifeLabs space: all 240 entries rewritten and published in 69 s
    (one full seed took 2–4 minutes before), the re-run wrote nothing in 7 s, and `demo:reset` kept the French.
  - **Merges keep other locales**, and `upsertEntry` / `patchEntry` take `{ locale }` for translations. Before, a
    merge replaced the whole field: LifeLabs' `demo:reset` restored the Home hero's English and wiped its French.
- **Reserved content type ids are refused** (`upsertType` → `checkTypeId`): ids that become one of Contentful's own
  GraphQL types (`location`, `asset`, `entry`, …, or ending in `Collection` / `Filter` / `Order`) broke every query
  on the LifeLabs site until the type was renamed (about 13 minutes).
- **QA fails fast:** `playwright.config.ts` stops after 3 failures (`QA_MAX_FAILURES`, 0 = all). LifeLabs' render
  check spent 9 minutes failing every page for one cause.
- **Optimization spec:** `fresh()` no longer opens a site page (its SDK could write a visitor id after the test's
  login: intermittent baseline, LifeLabs finding 8); the per-location tests expect the scenario whose audience holds
  that place, so demos with several location scenarios (Ontario and BC) pass.

- **Entry views:** every demo space gets the Content sidebar folders Global (🌐), Page Types (📄), Optimization
  (`nt_*`) and Components (🔷), one view per type, A–Z (Mike's ASPCA layout). One-type views drop the Content Type column: Name, Updated,
  Author, Status, plus Slug on page types (and Specialty Page on 📄 Page). `syncEntryViews()` in `lib.mjs`, run by
  `setup-models`, `seed-optimization` and the new `pnpm demo:views` (`--dry-run`). Hand-edited views survive.

From the ASPCA build (`FINDINGS.md` 3–19) and two decisions from Mike:

- **Space names are nice names.** A new space is called `<brand>-<project>` in capital case with spaces for dashes
  ("ASPCA Marketing Site"; the brand keeps its capitals). Folder, app id, API key, repo and Vercel project keep the
  slug. A space with the old slug name still counts as taken.
- **Vercel deploys are always public.** `deploy.mjs` turns Vercel Authentication off and checks the production URL
  answers 200 signed out. `--public` and the protected mode are gone, so every Vercel deploy needs `--approve-public`
  (or `HARNESS_ALLOW_PUBLIC_DEPLOY=1`). Findings 12 and 13 (protection settings, bypass secret) no longer apply.
- **deploy.mjs:** `--help` prints usage and unknown flags exit 2, never deploying (10). Attended runs need an explicit
  `--owner` and `--scope` (10, 14). `NEXT_PUBLIC_*` env vars go in as type `config`; a missing or refused
  `NEXT_PUBLIC_CF_SPACE` / `_ACCESS_TOKEN` / `_PREVIEW_ACCESS_TOKEN` stops the deploy instead of shipping a 500 (11).
- **`new` reads the deployment from the demo's brief** with the same parser as preflight, so a re-run without
  `--brief` no longer resets `deploy` to `none` (6).
- **Dev port 3000** for every demo (was a per-demo port); `DEMO.md` site links are relative, so the run sheet works
  inside the deployed command center (16, 17).
- **Geolocation is a scenario kind** (9, 18): `kind: "location"`, `scenario.json → locations` (with `inAudience`),
  a location switch in the Demo panel and command center, `/api/demo/visitor` → `location`, `setVisitorLocation`, and
  QA per location. Audiences use one location key, one condition per value, OR'd
  (`{ locations: { key: "region", values: [...] } }`); `rules/optimization.md` → Geolocation has the rule and when to ask.
- **Real visitor geolocation** (19): a location scenario also gets the visitor's real location before the first
  render (`rules/reference/real-geolocation.patch` for `src/proxy.ts` + the `demo/geo.ts` template: Vercel IP headers,
  or the Experience API's IP lookup locally). The Demo panel switch overrides it and Reset visitor returns to it. QA
  checks a fresh visitor is geolocated and pins the outside place (`inAudience: false`) for the baseline test.
- **Preview panel on the live site** (15): required, with `rules/reference/live-preview-panel.patch` (ACES 1.5.0) applied
  at scaffold until ACES supports it; `qa/preview.spec.ts` checks an override changes the server HTML.
- **Seed helpers:** `$entry` markers resolve at any depth (4); `link()` targets page keys and `"<type>:<key>"`, and
  refuses site paths for External Links (4); `upsertType` moves `helpText` to the editor interface (5).
- **QA templates** use `import.meta.dirname` (ESM) instead of `__dirname` (3).
- `demo-optimization` re-runs `aces doctor` after seeding: the Experience API can 404 until the first Personalization
  entries are published (7).

- **Fix: unattended builds never started.** `demo-mk1 new --unattended` passed the prompt right after
  `--allowedTools`, which takes several values, so Claude Code read the prompt as one more tool and stopped before
  doing anything (`--add-dir` has the same shape in attended runs). The prompt now follows `--`, and the dry run
  prints the exact argument list that runs. Found starting the ASPCA build from the suits (`demos_mk1_new`).

- **Fix: an unfilled brief parsed as real answers.** `parseBrief` read template placeholders as input: a blank
  brief reported the domain `https://www.brand-domain.com/}}`, an overview and optimization instructions, and the
  Deployment options line (`none | git | vercel … "public" …`) parsed as a public Vercel deploy. Placeholder-only lines
  and comments are now ignored, the URL is read outside placeholders, and the old options line counts as no choice.
  The template's Deployment line is now a placeholder (empty = none). Found when the Notes suit started creating
  briefs from `templates/brief.md`.

## 0.2.0

- **ACES 1.5.0.** Framework pin `create-aces-app@1.5.0`, template `brand-site` (ACES renamed `marketing-website` to
  Brand Site; the old name still works but prints a note). The new None template is plumbing only and isn't used.
  The cf component layout is unchanged from 1.4. New in the rules and skills:
  - **Optimization degrades to the baseline.** An Experience API that can't serve the environment no longer 500s;
    the site shows the baseline and logs one warning. `aces doctor` fails its new **Experience API** check, so the
    gate catches it. The scaffold and optimization skills say to fix the data bucket connection (environment
    phase), not the demo code.
  - Component names keep acronyms typed in capitals (`"FAQ List"` → title "FAQ List", code `CfFaqList`).
  - Verified with the 1.5 CLI in a scratch Brand Site: scaffold → `aces component add` → rsc flags `ui.tsx` →
    rule applied → rsc, structure, typecheck, lint and sync --check pass.
- **Fix: `bin/gate.mjs` didn't parse** (unescaped backticks in the rsc message, from the 1.4.0 change), so the gate
  couldn't run.
- **ACES 1.4.0.** Framework pin `create-aces-app@1.4.0`. Rules and skills use the 1.4 cf layout: `index.tsx` (the
  `Cf<Name>` entry point with `render` = server | client | ui | skeleton), `server.tsx`, `client.tsx`, `ui.tsx` (was
  `render.tsx`), `services.ts`, `skeleton.tsx`. The harness removes the `"use client"` the scaffold puts on `ui.tsx`
  (the gate's `rsc` check says so), and views render data they already have with `render="ui"`. Features keep ACES's
  `index.tsx` / `render.tsx` layout.
- **Implementation rules** (`rules/implementation.md`): folder structure (route files only in `src/app`; components
  and views in `src/libs/cf` or `src/libs/features/lib/<feature>/<part>/`), building a new feature, server vs static
  vs client components and when, data fetching by context, performance and clean code. The harness decides wherever
  ACES leaves a choice. New gate check `structure` (no components in `src/app`).
- **Performance: server components first.** `rules/aces.md` → Performance; the gate's new `rsc` check fails on any
  `"use client"` file a demo added without hooks, handlers or browser APIs; the components and theme skills say how
  (server renders, GET forms over React state, `priority` on the hero image and logo, variable fonts with `block` for
  display faces). Found on Four Seasons: the first load swapped fonts and left the hero grey.
- **Fix: everything showed under "All Visitors" in the Personalization preview panel.** `seed-optimization.mjs` gave
  audiences and experiences their own UUIDs (`nt_audience_id`, `nt_experience_id`); the panel groups experiences by the
  audience entry's `sys.id`, so nothing matched. Both ids are now the entry id (the app's convention), and
  `qa/preview.spec.ts` asserts it. Re-run `pnpm demo:optimization` in older demos (care.com, CubeSmart had the same).
- **Demo script on `/command-center`**: `DEMO.md` (imported as text, rendered by a small Markdown converter) at the top
  of the page, with site paths as links.
- **Preview panel rule**: `previewPanel: true`, and the Personalization preview panel must load in both Live Preview
  environments (local and production); `qa/preview.spec.ts` asserts `<ctfl-opt-preview-panel>` attaches in Draft Mode.
- **`/command-center`** in every demo (template route + Demo panel link): the presenter's home base with each
  scenario's trigger, UTM links and expected headline, the fake channels, personas with sign-in, pages, Contentful deep
  links (stable ids, same as the seed scripts) and environments. Extra links: `scenario.json` → `commandCenter.links`.
- **Deployment option** (`bin/deploy.mjs`, `demo-mk1 deploy`): after the QA gate, push to a GitHub repo
  `<owner>/<brand>-<project>` (private by default) and/or deploy to Vercel (project `<brand>-<project>`, Next.js,
  production). Credentials from `gh`/`vercel` logins or `GH_TOKEN`/`VERCEL_TOKEN`; owner, team and exposure are
  inputs. Protected by default; public needs approval. Never takes over an existing repo or project, never pushes
  `.env.local` or the management token. **Two Live Previews**: "ACES Live Preview" stays local, "Production
  (Vercel)" mirrors it on the production domain. `site.url` follows `VERCEL_PROJECT_PRODUCTION_URL` when deployed.
- **`demo-mk1` CLI** (`bin/demo-mk1.mjs`, `npm link`): `new` starts a demo from a terminal (asks for what's missing,
  preflight, writes `brief.md` and `.harness.json`) and opens Claude Code with `new-demo`, attended or headless
  (`--unattended`); `--no-agent` sets up only, and is what the `new-demo` skill runs when started in chat, so both
  starts are the same. Also `resume`, `status`, `reset`, and the phase scripts. `--dry-run` prints the Claude command.
- New **environment** phase (3), after research: `bin/environment.mjs` makes the Contentful side ready with the
  management token alone. It creates the space "<Brand> Demo" (with approval: `--create`, attended yes or
  `HARNESS_ALLOW_SPACE_CREATE=1`), the API key "<Brand> demo (MK I)", installs Contentful Personalization,
  connects the environment to the Development data bucket, and creates the `nt_*` content types if the app hasn't.
  Idempotent; given an existing space it fills in only what's missing.
- **One brand, many demos:** a new `project` input (`## Project`, `HARNESS_PROJECT`; default `marketing-site`) names the
  demo `<brand>-<project>`. That name is used for the space, the default target folder, the ACES app id, the API key
  and the dev port.
- **Never overwrites a space:** a given space is used only if it's empty (no content types, entries or assets besides
  `nt_*`); a taken space name stops the run; a folder only resumes its own recorded space and refuses another demo's.
  The scaffold takes the space only from `.harness.json`.
- A space ID is no longer a required input. New optional inputs: `organizationId`, `dataBucket`.
- The scaffold reads the space and API key from `.harness.json`; the run's recorded space wins over env vars.
- Preflight: no space means "will be created" (needs an organization); a missing Personalization app no longer blocks.
- Phases renumbered: plan is 4 through handoff 12.

## 0.1.0 (2026-12-04)

First version of Demo MK I.

- Inputs: one brief (Overview / Custom Content Types / Personalization/Optimization / Deployment) plus `CONTENTFUL_*`
  env vars, filled from the prompt, `HARNESS_BRIEF`, the environment, or by asking.
- Framework pin: `create-aces-app@1.2.2`, marketing website, Unstyled, Optimization (Hero, Banner, Lockup).
- Phases and skills: intake, research, plan, scaffold, theme, components, content types, seed, optimization, QA, handoff.
- Agents: `researcher` (parallel brand research) and `qa` (brand review of the screenshots).
- Templates copied into each demo:
  - Seed scripts: `lib.mjs`, models, content, optimization, reset.
  - `scenario.json`, the Demo panel, the fake login (Experience API identify), and the fake social and email pages.
  - Playwright QA, plus the PLAN, DEMO, RESEARCH and FINDINGS docs.
- bin: `preflight`, `scaffold` (API keys + create-aces-app + templates), `apply-templates`, `gate`.
