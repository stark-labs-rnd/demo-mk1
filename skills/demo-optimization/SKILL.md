---
name: demo-optimization
description: Demo MK I phase 10. Build the Contentful Optimization scenarios from demo/scenario.json - persona trait (fake login + fake users if the brand has a login), high-intent page view, outbound UTM campaign with fake social and email click-throughs, and an A/B test on the bottom-of-home CTA banner - seed audiences/variants/experiences and verify each trigger.
---

# Phase 10: Optimization

`$HARNESS` = `<this skill dir>/../..`. Rules: `$HARNESS/rules/optimization.md` (read it fully: rule shapes,
priority, persona login).

## Steps

1. **Finish `demo/scenario.json`:**
   - Real copy for every variant, the personas (traits, overview), the merge tags, the authoring edit target with
     its exact baseline copy, and the build-it-live draft.
   - The variant `fields` must be valid for the baseline's content type (required fields included).
   - If the brief asks for other use cases (geolocation, behavior on a section), add scenarios with `audience.location`
     or `audience.rules`, plus whatever site code sets that profile data. Location uses
     `features.optimization.location: "profile"` (see `$DEMO/AGENTS.md` → Optimization).
2. **Baselines are optimized:** every component in `scenario.json → baselines` has `optimization: true`. If one
   doesn't, run `pnpm exec aces component add-optimization <Name>`.
3. **Persona and fake login** (templates are already in place):
   - Persona avatars: `public/demo/avatars/<key>.svg` (illustrations, from `persona.svg`).
   - Login exists: add **Log in** to the header's secondary nav (seeded), and restyle `/login` cards with the brand
     skin (`[data-slot="login-card"]`).
   - The Demo panel shows the persona. If the brand's header shows a signed-in name, add it with a small client
     component that reads the `demo-persona` cookie.
4. **Fake channels:** fill `public/demo/social.html` and `email.html`:
   - logo URL (a Contentful asset URL or `/demo/…`)
   - the campaign creative, which has to match the outbound hero variant
   - CTA links from `scenario.json → outbound → channels`
   - the brand's primary color
   Keep the "Demo mock-up" notes.
5. **Seed:** `pnpm demo:optimization`. Run it twice: it's idempotent.
6. **Verify** with the site built and running:
   ```bash
   pnpm build && pnpm start &   # port from .harness.json
   pnpm qa -- --grep "persona|intent|outbound|abtest|baseline"
   ```
   If a variant doesn't show:
   - Is the environment connected to the data bucket? Since ACES 1.5 an unreachable Experience API renders the
     baseline everywhere and logs one server warning instead of a 500, so this looks like "no variant". `aces doctor`
     → **Experience API** says; fix it in the environment phase.
   - Are the experience **and** its baseline published?
   - Is the audience rule shape correct?
   - Is the profile stale? (Reset the visitor.)
   - Is the component optimized (`aces doctor`)?

## Exit check

Every scenario test passes, the screenshots in `qa/test-results/` show each variant, and the Personalization preview
panel loads in Draft Mode (`qa/preview.spec.ts`; `previewPanel: true`, see `rules/optimization.md` → Preview panel).
