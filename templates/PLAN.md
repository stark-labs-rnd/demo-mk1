# {{Brand}} demo: plan

Brief: `brief.md` · Research: `research/RESEARCH.md` · Harness: demo-mk1@{{version}} · ACES {{version}}

## Story (3 lines)
1. {{Who they are and what they want to see}}
2. {{The authoring moment: what gets edited live}}
3. {{The Optimization moment: what changes for whom}}

## Pages
| Page | Route | Source URL | Components (top → bottom) | Scenario role |
|---|---|---|---|---|
| Home | `/` | {{url}} | Hero*, …, Banner* (CTA) | baseline for all |
| {{Category}} | `/{{slug}}` | | | intent destination |
| Login | `/login` | — | persona cards | persona trigger (if login) |

`*` = optimized

## Components
| Component | Decision | Source UI | Notes |
|---|---|---|---|
| Hero | restyle + `variant` field | {{url}} | {{split, image right}} |
| {{Name}} | new (`aces component add`) | {{url}} | {{why ACES has no shape for it}} |

## Custom content types
| Type | Kind (page / shared / external) | Fields | Routes | Entries |
|---|---|---|---|---|

## Optimization (`demo/scenario.json`)
| Priority | Kind | Audience | Trigger | Baseline → variant |
|---|---|---|---|---|
| 1 | persona | trait `{{key}} = {{value}}` | login as {{persona}} | Home hero → … |
| 2 | intent | path contains `/{{category}}` | visit {{page}} → Home | … |
| 3 | outbound | `utm_campaign = {{slug}}` | social / email | Home hero → campaign |
| 4 | abtest | all visitors | — | Home CTA banner: Contact us / Learn more |

Personas: {{name — traits — one-line overview}}

## Comp
Part of this plan: approving the plan approves the comp. High level (layout, hierarchy, brand, copy), not
pixel-perfect, no interactions. Made with `bin/comp.mjs` (`comp/comp.json`).

| Page | Why it's in the comp | Desktop (1440) | Mobile (390) |
|---|---|---|---|
| Home | baseline for every scenario | `comp/home-1440.png` | `comp/home-390.png` |
| {{Key page}} | {{why: e.g. the main scenario's destination page}} | `comp/{{page}}-1440.png` | `comp/{{page}}-390.png` |

## Authoring story
- Edit target: {{component on Home}}, changing {{field}} from "…" to "…"
- Build-it-live draft: {{component}}, added to {{page}} via Add existing content

## Out of scope / risks
- {{blocked assets, missing app, anything to confirm}}
