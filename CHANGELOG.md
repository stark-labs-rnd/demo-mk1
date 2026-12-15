# Changelog

## Unreleased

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
