---
name: demo-theme
description: Demo MK I phase 6. Restyle the unstyled ACES site to the client brand from research/brand.json - tokens, fonts, surfaces, custom skin CSS per component, logo, favicon, header/footer layout and metadata - following ACES Restyling order.
---

# Phase 6: Theme

`$HARNESS` = `<this skill dir>/../..`. Rules: `$HARNESS/rules/brand.md`, plus `$DEMO/AGENTS.md` → **Restyling**.

## Steps

1. **Tokens** (`src/styles/tokens.css`): map `brand.json` colors onto the semantic tokens (page, alt, inverse,
   accent, action/action-hover, link, border, muted), with matching `on-*` colors that meet WCAG AA contrast. Set the
   radii and the type scale.
2. **Fonts** (`src/libs/theme/lib/fonts.ts`): the heading and body families, or their substitutes, via `next/font/google`.
   Prefer variable fonts and leave out the weight list (one file per family); `display: "block"` for heading and
   display faces, `"swap"` for body. The header logo and the hero image get `priority`.
3. **Custom skin:** create `src/styles/custom/` with one CSS file per component (button, header, footer, hero, banner,
   lockup, demo), targeting `[data-slot]` / `[data-variant]`. Import them in the order the template's `styles.css`
   documents. Get the slot names from the DOM.
4. **Chrome:** if the brand's header or footer layout differs from ACES's, use the `render` prop on
   `HeaderServer` / `FooterServer` with a server component in `src/libs/features/lib/brand/header/render.tsx`
   (`BrandHeader`; ACES's nav, search and drawer are its client islands). Logos come from the Apps entry, which gets seeded later; until then, the
   header shows the app name.
5. **Metadata:** `aces.config.ts` → site name, description, URL. Use `src/app/icon.svg` or `favicon.ico` from research.
6. Check it: run `pnpm dev`, open Home and one inner page at 1440px and 390px, and compare with
   `research/screens/`. Fix the three biggest differences.

## Exit check

`pnpm typecheck && pnpm lint` pass, and there are no hex values in TSX (`grep -rnE "#[0-9a-fA-F]{3,8}\b" src --include=*.tsx` finds
nothing new). The buttons, header and type match the brand at a glance in both viewports.
