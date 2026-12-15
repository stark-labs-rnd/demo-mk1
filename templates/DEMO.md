# Demo: {{Brand}} on Contentful

<!-- Actions only. No talk track, no paragraphs. Every step is a click, a URL or a command.
     Site links are RELATIVE ([Home](/), [Command center](/command-center)): /command-center embeds this file, so
     they work on localhost and on the deployed site alike. Never write http://localhost:… links here. -->

## Setup (once)
- `pnpm install` · `.env.local` (space `{{space}}` / `{{env}}`)
- Personalization app installed on the space

## Prep (before every run)
- Home base: [Command center](/command-center) (every trigger, UTM link, persona, location and Contentful shortcut)
1. `node --env-file=.env.local scripts/demo/reset.mjs`
2. `pnpm dev` (port {{port}}) → [Home](/)
3. Demo panel (bottom-right) → **Reset visitor**
4. Tabs:
   - Site: [Home](/)
   - Social: [Fake social post](/demo/social.html)
   - Email: [Fake email](/demo/email.html)
   - Contentful: Home (`{{home entry}}`) in Live Preview

## Run it
1. **Home tour:** {{2–3 things to point at}}
2. **Live Preview edit:** Home → **{{edit target}}** → {{field}}: "{{from}}" → "{{to}}" → **Publish**
3. **Build it live:** Page Body → **Add existing content** → **{{draft}}** → fill {{fields}} → **Publish all**
4. **Persona:** **Log in** → **{{persona}}** ({{trait}}) → Home shows "{{variant headline}}" → **Log out**
   (Geolocation instead, when the brief asks: Demo panel → **Visitor location** → **{{inside place}}** → Home shows
   "{{variant headline}}" → **{{outside place}}** → baseline)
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
- Every demo runs on localhost:3000 and shares its Optimization cookies: **Reset visitor** first.
- (Geolocation demos) Location is automatic: your real location is set on every new visitor, so inside the audience
  you see the variant right away. The Demo panel switch overrides it; **Reset visitor** returns to your real location.
  To show the baseline from inside the audience, pick **{{outside place}}**.
- Variants need both the experience and its baseline published.
