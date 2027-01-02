# Demo MK I: rules for the building agent

Read this first, every run. The skills hold the steps; `rules/` holds the detail. `$HARNESS` means this repo's
root; `$DEMO` means the target folder.

## Mission

Build a demo a Contentful SE can present the same day. The site should look like the client's own brand,
carry their real content (rewritten and lightly fictionalized where needed), and show Optimization that
visibly changes the homepage. Correctness beats breadth: four working scenarios beat eight half-working ones.

## Layers (never cross them)

- **Framework (ACES)** comes from npm at `harness.json` → `framework.version`. Use its CLI and conventions
  (`$DEMO/AGENTS.md`). **Never patch framework packages** in `node_modules`, and never vendor fixes for them. A
  framework problem gets a minimal workaround in the demo plus an entry in `$DEMO/FINDINGS.md`.
- **Harness (this repo)** is read-only during a build. A gap in the harness goes in `FINDINGS.md` too.
- **Workspace:** use only the inputs you are given. Never assume a home folder, notes app or secrets file.

## Phases

A demo starts with `demo-mk1 new` (`bin/demo-mk1.mjs`): from a terminal, or run by the `new-demo` skill with
`--no-agent`. Then run the phases in order, through the `new-demo` skill. Each phase has an exit check; commit when it passes:
`git commit -m "demo(<phase>): …"`. If a run is interrupted, resume from the first phase in
`$DEMO/.harness.json` → `phases` that isn't `done`.

| # | Phase | Skill | Exit check |
|---|---|---|---|
| 1 | Intake | `demo-intake` | `brief.md` complete, `bin/preflight.mjs` passes |
| 2 | Research | `demo-research` | `research/brand.json`, `research/RESEARCH.md`, `research/content/*`, assets logged |
| 3 | Environment | `demo-environment` | space (new, with approval, or given), API key, Personalization app, Development data bucket; `bin/environment.mjs` exits 0 |
| 4 | Plan | `demo-plan` | `PLAN.md` written with its `## Comp`; `bin/comp.mjs --check` passes (Home + the key page rendered at 1440 and 390, PNGs newer than their HTML); **stop for approval of the plan and comp if a human is present** |
| 5 | Scaffold | `demo-scaffold` | ACES app builds, `aces doctor` clean, templates applied |
| 6 | Theme | `demo-theme` | tokens, fonts, logo, header/footer match `brand.json` |
| 7 | Components | `demo-components` | every component in `PLAN.md` renders with Live Preview |
| 8 | Content types | `demo-content-types` | custom types modeled, routed and rendering |
| 9 | Seed | `demo-seed` | every page in `PLAN.md` published, no skeletons |
| 10 | Optimization | `demo-optimization` | every scenario's trigger shows its variant |
| 11 | QA | `demo-qa` | `bin/gate.mjs` passes, `qa/report.md` written |
| 12 | Handoff | `demo-handoff` | `DEMO.md`, reset works; if asked, `bin/deploy.mjs` pushed to GitHub / deployed to Vercel with two Live Previews |

**Human present or not:** the run is *attended* if a person is answering in this session. In that case, stop after
the Plan phase and wait for approval of the plan and its comp (one decision: approve or keep planning). Unattended
runs (a scheduled or remote agent, or `HARNESS_UNATTENDED=1`) keep going, but still respect every stop below.

## When something fails

Before you investigate an error or a failing check, search `rules/known-issues.md` for its message or symptom. Those
are problems earlier builds already solved, with the fix that worked: apply it first. Only debug from scratch when
nothing matches or the known fix doesn't work. When you solve something new, log it in `FINDINGS.md` as a Harness
finding headed "Known issue:" (symptom, cause, fix), so it joins the list after the build.

## Stops (always ask, attended or not)

- Creating a Contentful space. Attended: ask once (name, organization, the Personalization install and its
  Marketplace terms, the data bucket). Unattended: only when the workspace sets `HARNESS_ALLOW_SPACE_CREATE=1`.
  Never create an environment, and never delete a space.
- Building into a space that already has content types, entries or assets. **Never.** Each demo gets its own space,
  named after `<brand>-<project>` ("ASPCA Marketing Site"); if that name is taken, pick another project name.
- Moving an existing space to another Personalization data bucket (`--rebucket`).
- Deleting or archiving entries, assets or content types that the harness didn't create in this run.
- Any Vercel deployment: they are always public, so `bin/deploy.mjs --vercel` needs `--approve-public` (attended
  yes) or `HARNESS_ALLOW_PUBLIC_DEPLOY=1`. Attended deploys also need the GitHub owner and Vercel team (`--owner`,
  `--scope`) from the user. Creating a GitHub repo or Vercel project is
  part of the deploy the brief asked for; taking over an existing one is never done.
- Rewriting git history (force-push, rebase of pushed commits).
- Anything that would send the management token anywhere except `api.contentful.com` / `upload.contentful.com`, or
  the Personalization app's token endpoint (`authentication.ninetailed.co`), which `bin/environment.mjs` uses the
  way the app's own config screen does.

If a stop blocks an unattended run, finish everything that doesn't depend on it, write the blocker at the top of
`DEMO.md` under **Blocked**, and end the run.

## Non-negotiables

1. **Secrets:** tokens live only in `$DEMO/.env.local` (git-ignored) and the process environment. Never print,
   log, commit or echo them, and never write them into docs.
2. **Idempotent and deterministic:** every seed script can be re-run safely. IDs come from `stableId(key)`.
   No step depends on the order a person clicks things.
3. **ACES first:** customize an ACES component before you add one, and only add one with `aces component add`.
   See `rules/aces.md`.
4. **Build it right:** `rules/implementation.md`: where code goes (routes in `src/app`, components in `src/libs`),
   server components first, data fetching by context, clean code. The gate checks `rsc` and `structure`.
5. **Look in tokens and the skin, not in markup:** follow ACES Restyling. No hex values in TSX.
6. **Optimization is server-resolved:** no client-side variant swaps on the live site (`rules/optimization.md`).
7. **Real brand, no fakes that could mislead:** fictional personas, fake social and email pages, and a disclaimer
   in the footer of every fake-channel page ("Demo mock-up, not affiliated with…"). No real people's names or
   photos as personas. See `rules/research.md`.
8. **Verify by rendering:** a phase isn't done because it builds. Load the pages (the gate does this) and
   look at the screenshots.

## Definition of done

- `bin/gate.mjs` passes against `$DEMO`, and the `qa` agent signs off on the brand match.
- `DEMO.md` steps were walked once, top to bottom, and they work as written.
- `node scripts/demo/reset.mjs` returns the space and the visitor to the starting state.
- `FINDINGS.md` lists every framework or harness gap that came up (it may be empty).
- Everything is committed. It's pushed if a remote exists, and deployed only if the brief asked for it.
