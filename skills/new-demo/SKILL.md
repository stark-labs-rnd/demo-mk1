---
name: new-demo
description: Demo MK I entry point. Build a custom, branded marketing-site demo for a client on the ACES framework with Contentful content and Optimization (persona, high-intent, outbound campaign, A/B test), from a brief. Use when asked to "build a demo for <brand>", "new demo", "run Demo MK I", or given a client brief/notes to turn into a demo site. Also resumes an interrupted build.
---

# Demo MK I: new demo

`$HARNESS` is this plugin's root: two folders up from this skill's directory (`<this dir>/../..`). Resolve it
to an absolute path first. Read `$HARNESS/HARNESS.md` now; it holds the rules for every phase.

## Start

Starting a demo is the same whether a person runs `demo-mk1 new` in a terminal or asks you in chat. The CLI collects
the inputs, runs preflight, writes `$DEMO/brief.md` and `$DEMO/.harness.json`, then starts Claude Code with this
skill. When you're asked in chat, run that same start yourself and continue here:

```bash
node $HARNESS/bin/demo-mk1.mjs new --no-agent --json --brand "<Brand>" --project <project> \
  [--domain <url>] [--brief <file>] [--target <dir>] [--org <id>] [--space <empty space id>]
```

- Exit `0`: `ready`, with `slug` (`<brand>-<project>`) and `target`. That's `$DEMO`.
- Exit `2`: `needs` lists what's missing (`organizations` lists the choices for a new space). Ask for exactly those,
  using `$HARNESS/questions/intake.md`, and run it again. Never ask for a token's value.
- The project defaults to `marketing-site`. Ask which demo it is when the brand may already have one.

If you were started *by* the CLI, this is already done: the prompt names the brand, project, target and brief.

## Run

1. **Resume?** If the target folder already holds `.harness.json`, read its `phases` and continue from the first one
   that isn't `"done"`. Tell the user which phase you're resuming.
2. Run the phases in order. Each one has its own skill: read that skill's `SKILL.md` from
   `$HARNESS/skills/<name>/` and follow it.

| # | Phase | Skill |
|---|---|---|
| 1 | intake | `demo-intake` |
| 2 | research | `demo-research` |
| 3 | environment | `demo-environment` (creating a space needs approval) |
| 4 | plan | `demo-plan` (plan + comp; stop for approval if a human is present) |
| 5 | scaffold | `demo-scaffold` |
| 6 | theme | `demo-theme` |
| 7 | components | `demo-components` |
| 8 | content-types | `demo-content-types` (skip if the brief has none) |
| 9 | seed | `demo-seed` |
| 10 | optimization | `demo-optimization` |
| 11 | qa | `demo-qa` |
| 12 | handoff | `demo-handoff` |

3. After each phase passes its exit check:
   - Mark it in `$DEMO/.harness.json`: `"phases": { "<phase>": "done" }`. Merge into the existing JSON; don't replace it.
   - Commit: `git add -A && git commit -m "demo(<phase>): <what>"`. Before scaffolding there's no repo yet. The
     intake files are committed with the scaffold.
   - Post one line to the user: the phase, what came out of it, and what's next.
4. **Order matters**: the environment comes after research so the space is named for the brand; theme comes before components so customizations happen in the brand's look; seeding comes before
   Optimization so the baselines exist.

## Working style

- Use **TaskCreate / TodoWrite** for the phases so progress is visible.
- Run independent work in parallel: researchers (one per area), and the seed scripts for unrelated pages.
- When a step fails, search `$HARNESS/rules/known-issues.md` for the error or symptom first and apply the proven fix
  before trying anything new (`HARNESS.md` → When something fails).
- When a phase fails its exit check twice for the same reason, stop and report (attended), or write it under
  **Blocked** in `DEMO.md` and move on to the phases that don't depend on it (unattended).
- Keep the user's context light. Long output (crawls, builds) goes to files, and you report the conclusion.
