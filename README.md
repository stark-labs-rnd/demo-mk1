# Demo MK I

A build harness that turns a **client brief** into a **custom marketing-site demo**. It is built on the
[ACES](https://www.npmjs.com/package/create-aces-app) framework, branded to the client, seeded in their Contentful
space, and personalized with Contentful Optimization.

**Layers:** Framework (ACES), then **Harness (this repo)**, then Workspace (your machine).
The harness holds the rules, intake, research, seed scripts, skills and the QA gate. It fetches ACES from npm at
the pinned version in `harness.json`, and it never assumes anything about your machine. If an input is missing, it asks.

## What a run produces

A Contentful space named after the demo `<brand>-<project>` in capital case (for example "CubeSmart Marketing Site", "CubeSmart Portal"; created with
your OK, or an empty one you give it), with an API key,
the Contentful Personalization app installed and the environment connected to the **Development** data bucket.

In the target folder, a git repo containing:

- An ACES Brand Site (the marketing-site template): unstyled base, restyled to the brand, with Optimization installed.
- Content seeded from research on the brand's own site: pages, custom content types, and images with a source log.
- Optimization, in this priority order (unless the brief says otherwise):
  1. **Persona:** a trait personalizes Home, with a fake login and fake users if the brand has a login.
  2. **High intent:** a page view on a category or service, then Home changes.
  3. **Outbound:** fake social post and email click-throughs with `utm_campaign` swap the Home hero.
  4. **A/B test:** the bottom-of-Home CTA banner, for all visitors.
- A **Demo panel**: Reset visitor, current persona, and segment shortcuts.
- **`/command-center`**: the presenter's home base. Every scenario with its trigger, UTM links and expected
  headline, the fake social post and email, personas with sign-in buttons, every page, Contentful deep links
  (audiences, experiences, variants, baselines, the authoring entries) and the local/live/repo URLs. Built from
  `demo/scenario.json`, `.harness.json` and `qa/pages.json`, so it stays current; extra links go in
  `scenario.json` → `commandCenter.links`.
- `DEMO.md`: a short, actions-only run sheet. `scripts/demo/reset.mjs` resets everything between runs.
- `qa/`: Playwright specs and the last gate report.

## Install

```bash
# as a Claude Code plugin (recommended)
/plugin marketplace add <git url of this repo>
/plugin install demo-mk1@demo-mk1

# or try it from a checkout
claude --plugin-dir /path/to/demo-mkI
```

Then ask: **"Build a demo for <brand>"**, or run the `new-demo` skill.

## Start a demo from the command line

The same start works from a terminal. `demo-mk1 new` collects the inputs (it asks in a terminal), runs preflight,
writes `brief.md` and `.harness.json` into the demo folder, then opens Claude Code with the `new-demo` skill:

```bash
npm link                      # once, in this repo: puts `demo-mk1` on your PATH (or run node bin/demo-mk1.mjs)
export CONTENTFUL_MANAGEMENT_TOKEN=…

demo-mk1 new --brand "CubeSmart" --project portal --domain https://www.cubesmart.com
demo-mk1 new --brief notes/cubesmart.md --brand "CubeSmart" --org <org id>       # from a client note
demo-mk1 new … --unattended --allow-create-space                                 # headless (claude -p)
demo-mk1 new … --no-agent                                                        # set up only; build yourself
demo-mk1 status   --target ./cubesmart-portal
demo-mk1 resume   --target ./cubesmart-portal
demo-mk1 reset    --target ./cubesmart-portal
demo-mk1 deploy --git --vercel --approve-public --owner <o> --scope <team>      # GitHub + public Vercel, two Live Previews
demo-mk1 preflight | env | scaffold | gate …                                     # the phase scripts
```

An agent asked in chat runs `demo-mk1 new --no-agent --json` itself, so both ways start a demo identically.
`--dry-run` prints the Claude Code command instead of running it. Headless runs allow only the tools they need
(`node`, `pnpm`, `npx`, `git`, file edits, web research, subagents) with `--permission-mode acceptEdits`;
pass `--permission-mode` to change that.

## Inputs

The harness takes one brief (`templates/brief.md` shows the format) plus environment variables. It gets each one from:
1. the prompt,
2. a brief file at `HARNESS_BRIEF`,
3. the environment,
4. a question in the prompt, for anything still missing.

| Input | Where | Required |
|---|---|---|
| Brand name | `# <Brand>` heading | yes |
| Brand domain | first URL in the brief | yes |
| Project | `## Project` or `HARNESS_PROJECT` | no (`marketing-site`) |
| Overview instructions | `## Overview` | no (steers research and build) |
| Custom content types | `## Custom Content Types` | no |
| Optimization instructions | `## Personalization/Optimization` | no (default playbook) |
| Deployment | `## Deployment` or `HARNESS_DEPLOY` | no (`none` · `git` · `vercel`) |
| GitHub owner / visibility | `HARNESS_GIT_OWNER`, `HARNESS_GIT_VISIBILITY` | owner when attended (unattended: signed-in gh user) · `private` |
| Vercel team | `VERCEL_SCOPE` | when attended (unattended: CLI scope). Vercel deploys are always public |
| GitHub / Vercel credentials | `gh` / `vercel` logins, or `GH_TOKEN`, `VERCEL_TOKEN` | only to deploy |
| Target folder | prompt or `HARNESS_TARGET_DIR` | no (`./<brand>-<project>`) |
| Management token | `CONTENTFUL_MANAGEMENT_TOKEN` | yes |
| Organization | `CONTENTFUL_ORGANIZATION_ID` | only to create a space when the token sees several orgs |
| Existing space / environment | `CONTENTFUL_SPACE_ID`, `CONTENTFUL_ENVIRONMENT` | no (a new space is created; a given one must be empty) / `master` |
| Data bucket | `HARNESS_DATA_BUCKET` | no (`development`) |
| Delivery / Preview tokens | `CONTENTFUL_DELIVERY_TOKEN`, `CONTENTFUL_PREVIEW_TOKEN` | no (from the API key it creates) |

The **environment** phase (after research) does the Contentful setup with the management token alone: it creates
the space, an API key, installs Contentful Personalization (accepting its Marketplace terms) and connects the
Development data bucket. Creating a space always needs approval: a yes in the session, or `HARNESS_ALLOW_SPACE_CREATE=1` for
unattended runs.

**One brand, many demos.** Each demo is named `<brand>-<project>`, and that one name is used for the code folder,
the ACES app id and the API key; the space gets its nice form ("CubeSmart Portal"). Every demo runs on port 3000. The harness **never builds into a space that already has
models or content**: a given space must be empty, a taken space name stops the run (pick another project), and a
demo folder only ever resumes its own recorded space.

## What a workspace provides

A workspace (a machine that runs builds on its own) sets `HARNESS_BRIEF` to a client note, exports the Contentful
variables from its own secret store (and `HARNESS_ALLOW_SPACE_CREATE=1` if unattended runs may create spaces), and grants the commands in `harness.json` → `requires`. Nothing in this repo
refers to a particular workspace.

## Layout

| Path | What |
|---|---|
| `HARNESS.md` | The rules every agent reads first: phases, exit checks, stops, definition of done |
| `harness.json` | Framework pin, inputs, what a workspace must grant |
| `skills/` | `new-demo` (entry point) and one skill per phase |
| `agents/` | `researcher` (brand research) and `qa` (runs and judges the gate) |
| `rules/` | Detail the skills link to: ACES, research, brand, content, Optimization (safety stops are in `HARNESS.md`). `rules/known-issues.md` lists problems earlier builds solved and the fix that worked: agents check it before debugging |
| `questions/intake.md` | What to ask for each missing input |
| `templates/` | Files copied **into** the demo. After that the demo owns them (`templates/comp/page.html` is the plan's comp page) |
| `bin/` | `demo-mk1` (the CLI) and plain Node scripts: `preflight`, `environment`, `scaffold`, `apply-templates`, `comp` (renders the plan's comp), `gate`, `deploy` |
| `test/` | `pnpm test` (`node --test`, no dependencies): checks for the harness's own scripts |

**Delete test:** after a build, delete this harness. The demo must still run, reset and pass its own `qa/`.

## Versioning

Tag releases (`v0.1.0`…). Each demo records the harness and framework versions that built it in `.harness.json`.
To change the framework pin, update `harness.json` → `framework.version`, run a dry build, and note it in `CHANGELOG.md`.
