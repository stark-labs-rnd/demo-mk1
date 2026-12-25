# Known issues and proven fixes

Problems earlier builds hit, what caused them and the fix that worked. **When something fails, look here first**:
search this file for the error text or the symptom before you investigate or try anything new. If an entry matches,
apply its fix. If it doesn't work, or nothing matches, debug as usual.

**When you solve a new problem**, add an entry at the end of its section in the same shape. The harness is read-only
during a build, so put the entry in `$DEMO/FINDINGS.md` as a Harness finding headed "Known issue:" and Mike adds it
here. Keep entries short: the symptom someone would see, the cause, the fix, and where it came from.

Entries marked **(fixed in the harness)** are handled by the scripts now. Keep them so the symptom is still easy to
recognise if it comes back (a new ACES or API version, an older demo).

## Environment and Contentful

### Experience API answers 404 ERR_CONFIG_NOT_FOUND after connecting
- **Symptom:** pages render baseline content only; Experience API calls return
  `404 {"error":{"code":"ERR_CONFIG_NOT_FOUND"}}` ("Organization or environment not found"), sometimes for hours.
  `aces doctor` can still say "Experience API connected" (its probe sends no events, and the 400 it gets back is
  validation, not proof the environment is served).
- **Cause:** the Personalization connection was created but never went live on the Experience API side.
- **Fix:** re-save the same connection without moving it: `PATCH …/connections/<id>` with the same `dataBucket`. The
  API answered 200 within a minute. To check, POST one real `page` event to
  `https://experience.ninetailed.co/v3/spaces/<space>/environments/<env>/profiles`: 200 with a profile means live.
  **(Fixed in the harness:** `bin/environment.mjs` probes with a page event and re-saves once.)
- **From:** LifeLabs (finding 7).

### Entry views: PUT /ui_config fails 422 "roles … expected type: Array"
- **Symptom:** `pnpm demo:models` / `demo:views` fail at the views step with a 422 on `PUT /ui_config`.
- **Cause:** the CMA no longer accepts `roles: null` on a view.
- **Fix:** send `roles: []` (and turn any `null` read back into `[]`). **(Fixed in the harness:** `lib.mjs`.)
- **From:** LifeLabs (finding 3).

### Live Preview sync fails 400 "content_type and entity_type are mutually exclusive"
- **Symptom:** a second `bin/deploy.mjs` run (or `aces previews`) fails updating "Production (Vercel)":
  `PUT /preview_environments/<id>` → 400.
- **Cause:** the configurations read back from the API carry both `contentType` and `entityType`/`entityId`; the
  API rejects both on the way back in. And a `PUT` doesn't replace the configuration list: one that sends
  `contentType` only is accepted but **appends** a second copy of every type (seen on LifeLabs: 25 became 50).
- **Fix:** never `PUT` a preview environment. Compare it with what it should be (type, URL, enabled); if it already
  matches, leave it; otherwise delete it and create one new environment with `contentType`-only configurations.
  Never leave two "Production (Vercel)". **(Fixed in the harness:** `bin/deploy.mjs`.)
- **From:** LifeLabs (finding 12).

## Content model and GraphQL

### Every query fails: 400 Unknown type "Location"
- **Symptom:** header, footer and page queries all fail with `Unknown type "Location"` (or Asset, Entry, Query…).
- **Cause:** a content type id that Contentful's GraphQL API reserves. It names the type `ContentTypeLocation`, so
  ACES's generated `... on Location` fragments break the whole schema.
- **Fix:** remap to a specific id and keep the brand's name for editors and in the URL: `aces page add "Service
  Centre" --listing --path locations`, display name "📄 Location". List of reserved ids:
  `skills/demo-content-types/SKILL.md` → Type ids. **(Caught by the harness:** `upsertType` and `syncEntryViews`
  refuse reserved ids with suggestions.)
- **From:** LifeLabs (finding 5).

## Optimization

### Toggling the preview panel on the live site changes nothing
- **Symptom:** the Personalization preview panel shows on the deployed site but switching audiences doesn't change
  the page.
- **Cause:** ACES mounts the panel for Draft Mode only (by design); on the live site variants resolve on the server
  and the panel's overrides stay in the browser.
- **Fix:** apply `rules/reference/live-preview-panel.patch` at scaffold (`rules/optimization.md` → Preview panel).
- **From:** ASPCA, LifeLabs.

### A visitor's variant is lost right after login, location or booking (intermittent)
- **Symptom:** right after the demo creates or updates a profile, the next page shows the baseline and a new
  visitor id; it works on a retry.
- **Cause:** read-after-write lag. The Experience API can still 404 a profile id it issued a moment ago, and the
  ACES Optimization proxy drops an id the first time it 404s.
- **Fix:** until ACES retries the 404 (proposed for ACES), mark ids the demo just received as verified: set the
  `aces-opt-verified` cookie for them in the demo routes and `proxy.ts`, marked `FINDINGS: <n>`.
- **From:** LifeLabs (finding 9).

### The first persona test intermittently renders the baseline
- **Symptom:** `qa/optimization.spec.ts` persona tests pass on retry; the first one shows the baseline.
- **Cause:** `fresh()` cleared cookies while a site page was open; that page's Optimization SDK wrote its own
  `ctfl-opt-aid` after the test's API login.
- **Fix:** go to `about:blank` before clearing cookies. **(Fixed in the harness template.)**
- **From:** LifeLabs (finding 8).

## QA gate and tooling

### `pnpm lint` reports hundreds of errors after a Playwright run
- **Symptom:** about 220 lint errors in `qa/playwright-report/` (the minified trace viewer).
- **Cause:** ESLint scans Playwright's output folders.
- **Fix:** add `qa/playwright-report/**` and `qa/test-results/**` to the ESLint `globalIgnores`. **(Fixed in the
  harness:** `bin/apply-templates.mjs`.)
- **From:** LifeLabs (finding 6).

### `gate.mjs --only <check>` wiped the Brand review in qa/report.md
- **Symptom:** after a targeted re-run, `qa/report.md` holds only that check and the qa agent's Brand review is gone.
- **Cause:** `--only` rewrote the whole report.
- **Fix:** `--only` now updates that check's row and keeps the rest of the report. **(Fixed in the harness.)**
- **From:** LifeLabs (finding 11).

## Intake

### Preflight takes the wrong brand domain from the brief
- **Symptom:** research starts on a subdomain or another site (LifeLabs got `myvisit.lifelabs.com`).
- **Cause:** the brief's URL line still had template braces (`{{https://…}}`), so preflight skipped it and took the
  first bare URL further down.
- **Fix:** correct the brief's URL line (no braces) and re-run preflight.
- **From:** LifeLabs (finding 2).
