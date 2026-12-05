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
| Target folder | "Where should I build it?" | `./<brand-slug>-demo` |
| Space ID | "Which Contentful space? (ID; it needs the Personalization app installed)" | none (required). Never create one without asking |
| Environment | (only if the space has several) "Which environment?" | `master` |
| Management token | "I need a Contentful management token. Set `CONTENTFUL_MANAGEMENT_TOKEN` in the environment (don't paste it in chat), then tell me when it's done." | none (required) |
| Deployment | "Deploy when done? (none / Vercel preview / Vercel production)" | none |

Notes:
- Never ask for a token's value in chat. Ask the user to set the environment variable, then re-run preflight.
- Delivery and Preview tokens are optional: `bin/scaffold.mjs` creates an API key named `"<Brand> demo (MK I)"` if
  none is given.
- If the brand domain blocks fetching, don't ask the user for anything. Follow the fallbacks in `rules/research.md`.
