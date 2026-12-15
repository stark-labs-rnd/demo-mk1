# Intake questions

Ask only for what is missing after reading the prompt, `HARNESS_BRIEF` and the environment. Ask everything at once
(one message, or one AskUserQuestion call with up to 4 questions per round), and give the default.

| Missing | Ask | Default if the user says "you pick" |
|---|---|---|
| Brand name | "Which brand is this demo for?" | none (required) |
| Brand domain | "What's their website? (the URL to research)" | none (required) |
| Overview | "Anything the demo must show or focus on? (pain points, a page to copy, the story)" | Brand homepage + Live Preview authoring + Optimization |
| Custom content types | "Any content beyond pages and articles? (products, locations, recipes…)" | None |
| Optimization | "Use the default scenarios (persona, high intent, outbound campaign, A/B test) or something specific?" | Default playbook |
| Project | "Which demo is this for <Brand>? (marketing-site, portal, product-app…) It names the space and the folder." | `marketing-site` |
| Target folder | "Where should I build it?" | `./<brand>-<project>` |
| Space | Don't ask. No space ID means the environment phase creates `<brand>-<project>`. A space the user gives is used only if it's empty | new space |
| Organization | (only with no space ID, and the token sees several orgs) "Which Contentful organization should the new space go in?" List the names from preflight's `organizations` | none (required to create) |
| Environment | (only for a given space with several) "Which environment?" | `master` |
| Data bucket | Don't ask | `development` |
| Management token | "I need a Contentful management token. Set `CONTENTFUL_MANAGEMENT_TOKEN` in the environment (don't paste it in chat), then tell me when it's done." | none (required) |
| Deployment | "Deploy when done? (none / GitHub / GitHub + Vercel, which is a public URL). Which GitHub owner and Vercel team?" | none · private repo · owner and team: ask when attended (unattended: the gh user, the CLI's Vercel scope) |

Notes:
- Never ask for a token's value in chat. Ask the user to set the environment variable, then re-run preflight.
- Delivery and Preview tokens are optional: the environment phase creates an API key named `<brand>-<project> (Demo MK I)`,
  installs Contentful Personalization and connects the Development data bucket.
- Approval to create the space is asked in the environment phase, after research, not at intake.
- If the brand domain blocks fetching, don't ask the user for anything. Follow the fallbacks in `rules/research.md`.
