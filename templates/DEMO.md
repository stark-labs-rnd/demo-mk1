# Demo: {{Brand}} on Contentful

<!-- Actions only. No talk track, no paragraphs. Every step is a click, a URL or a command. -->

## Setup (once)
- `pnpm install` · `.env.local` (space `{{space}}` / `{{env}}`)
- Personalization app installed on the space

## Prep (before every run)
- Home base: http://localhost:{{port}}/command-center (every trigger, UTM link, persona and Contentful shortcut)
1. `node --env-file=.env.local scripts/demo/reset.mjs`
2. `pnpm dev` → http://localhost:{{port}}
3. Demo panel (bottom-right) → **Reset visitor**
4. Tabs:
   - Site: http://localhost:{{port}}
   - Social: http://localhost:{{port}}/demo/social.html
   - Email: http://localhost:{{port}}/demo/email.html
   - Contentful: Home (`{{home entry}}`) in Live Preview

## Run it
1. **Home tour:** {{2–3 things to point at}}
2. **Live Preview edit:** Home → **{{edit target}}** → {{field}}: "{{from}}" → "{{to}}" → **Publish**
3. **Build it live:** Page Body → **Add existing content** → **{{draft}}** → fill {{fields}} → **Publish all**
4. **Persona:** **Log in** → **{{persona}}** ({{trait}}) → Home shows "{{variant headline}}" → **Log out**
5. **High intent:** **Reset visitor** → open **{{category page}}** → logo → Home shows "{{variant headline}}"
6. **Outbound:** **Reset visitor** → Social tab → **{{CTA}}** → Home shows "{{campaign headline}}" (Email tab: same)
7. **A/B test:** Contentful → Home → **{{banner}}** → Optimization → experiment *{{name}}* (50/50, All visitors)
8. **Show the setup:** Contentful → Optimization → Audiences ({{n}}) · Experiences ({{n}})

## Reset
`node --env-file=.env.local scripts/demo/reset.mjs` · Demo panel → **Reset visitor**

## Personas
| Name | Traits | Overview |
|---|---|---|
| {{name}} | `{{key}}={{value}}` | {{one line the presenter can read}} |

## Gotchas
- Other demos on localhost share Optimization cookies: run on port {{port}}, and Reset visitor first.
- Variants need both the experience and its baseline published.
