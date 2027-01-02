# Rules: theming to the brand

Goal: someone from the brand's team glances at the homepage and recognizes their site. Match the **feel**:
color, type, density, button shapes, imagery and header layout. Don't clone pixel for pixel.
The comp approved with the plan (`comp/`) sets the layout and hierarchy of Home and the key page.

## Order of moves (ACES Restyling)

1. **Tokens** (`src/styles/tokens.css`): map `research/brand.json` onto ACES's semantic tokens:
   - surfaces: page, alt, inverse, accent, overlay
   - action and link colors
   - radii (control, card)
   - the type scale
2. **Fonts** (`src/libs/theme/lib/fonts.ts`): the brand's families, or their `substitute`, through `next/font/google`.
3. **Surfaces:** put `data-surface` on bands that differ (dark promo strips, accent sections).
4. **Skin CSS:** the template is Unstyled, so write the brand's look in `src/styles/custom/*.css` against
   `[data-slot]` / `[data-variant]` hooks. One file per component (`button.css`, `hero.css`, `header.css`…).
5. **Markup:** a cf component's `ui.tsx` changes only when its layout really differs (for example, a hero with a
   search box or a split layout).
6. **Chrome:** if the brand's header or footer layout differs, pass `render` to `HeaderServer` / `FooterServer`
   (`src/app/layout.tsx`), using Apps entry data.

## Checklist

- [ ] Logo in the header (and a knockout version on dark surfaces), plus a favicon (`src/app/favicon.ico` or `icon.svg`).
- [ ] Primary button = the brand's primary CTA (color, radius, case, weight). The secondary and link styles too.
- [ ] H1, H2 and body sizes and weights within ~10% of the source.
- [ ] Header: same nav order, utility links and CTA button. The sticky behavior matches.
- [ ] Footer: same columns (trimmed), legal line, social icons.
- [ ] Imagery: the same crop style (full-bleed, rounded or masked) and overlay treatment.
- [ ] Metadata: site title, description, Open Graph image (`aces.config.ts` → site).
- [ ] Mobile: the header collapses and the hero stacks cleanly at 390px.
- [ ] Matches the approved comp (layout and hierarchy): Home and the key page have the sections of `comp/<page>-1440.png`
      / `-390.png`, in that order and with the same emphasis. The comp is part of the approved plan; a change to it goes in `PLAN.md`.

## Never

- Hex or rgb values, or palette classes (`bg-red-600`), in TSX. Use semantic utilities or the skin.
- A parallel class system (`.brand-btn`). Restyle the existing `data-slot`s instead.
- Webfont files copied from the brand's site.
