# Rules: implementation (how to build in a demo)

ACES gives the parts: components, features, the CLI, the conventions in `$DEMO/AGENTS.md` (the authority on
framework APIs). **This file decides how the harness builds with them**: where code goes, what renders on the server,
how data is fetched, and what clean code looks like here. Where ACES offers a choice (a client or a server component,
cached or fresh data), follow this file. The gate checks the parts it can (`rsc`, `structure`).

## 1. Folder structure

Everything has one home. Routes route; components live in `libs`.

| Path | Holds | Never |
|---|---|---|
| `src/app/**` | Route files only: `page.tsx`, `layout.tsx`, `route.ts`, `not-found.tsx` / `error.tsx` / `loading.tsx`, and the route's own `services.ts` + `preview.tsx` that `aces page add` generates | Components, views, private `_folders` of UI. A page composes features; it doesn't define them |
| `src/libs/cf/lib/cf-<name>/` | Contentful components (one content type each): `index.tsx` (server: fetch + render), `render.tsx` (markup), `services.ts` (GraphQL), `client.tsx` (Live Preview), `skeleton.tsx`. Created with `aces component add` | Fetching in `render.tsx`; page-level layout |
| `src/libs/features/lib/<feature>/<part>/` | Everything else the site does: page-type views (`properties/property-view/render.tsx`), brand chrome (`brand/header/render.tsx`), shared pieces (`detail-hero/render.tsx`), demo tooling (`demo/`). Same file roles as cf components: `index.tsx` / `render.tsx` / `services.ts` | One file holding several unrelated components |
| `src/libs/ui/` | ACES primitives (Button, Container, Image…). Extend, don't fork | Brand styling (that's the skin) |
| `src/libs/mock-<system>/` | A mocked external system (data + types), alias `@aces/mock-<system>`; its API in `src/app/api/mock/<system>/` | Contentful data |
| `src/styles/custom/` | The brand's look (skin CSS per component) | Hex values in TSX instead |
| `scripts/demo/`, `demo/`, `qa/` | Seed scripts, `scenario.json`, Playwright specs | App code |

Naming: kebab-case files and folders, PascalCase components, `Cf<Name>` for cf components, `<Name>View` for a page
type's view, `Brand<Part>` for brand chrome. Import by path (`@aces/features/lib/<feature>/<part>/render`); don't add
demo code to ACES's barrels.

## 2. Building a new feature

1. Pick the home from the table. New content type with its own UI → `aces component add` (block in a page body) or
   `aces page add` (routed type); everything else → `src/libs/features/lib/<feature>/`.
2. Split by role:
   - `services.ts`: the GraphQL query and a `fetch…` function, typed.
   - `index.tsx`: a server component that fetches and renders (or the route's `page.tsx` does the fetching).
   - `render.tsx`: markup only, props in, JSX out. No fetching, no hooks.
   - `client.tsx` / `preview.tsx`: only for Live Preview (fetch with the preview client, `useContentfulLiveUpdates`).
3. Live Preview tags: `ContentfulLivePreview.getProps({ entryId, fieldId, locale })` on every editable element.
4. Look: `data-slot` hooks in markup, styles in `src/styles/custom/<feature>.css` (semantic tokens only).
5. Wire the route (`page.tsx` composes it), add the route to `qa/pages.json`, and add demo links to
   `scenario.json` → `commandCenter.links` if a presenter needs them.

## 3. Server, static and client: which and when

**Server components (RSC) by default.** Every cf `render.tsx`, view, card, listing, header and footer the harness
writes is a server component: no `"use client"`, no hooks, no event handlers. Live Preview reuses the same `render.tsx`
inside its client wrapper, so it must stay free of server-only APIs too (a shared component).

**Static (SSG) where the content allows.** In ACES the root layout reads cookies and Draft Mode and Optimization picks
variants per visitor, so pages render per request; that's correct for a personalized demo, don't fight it. What can
be static is: build-time imports (`scenario.json`, `DEMO.md` as text, mock data modules), files in `public/`
(`/demo/social.html`), and route handlers with no request input. Don't add `generateStaticParams` to routes the
layout makes dynamic.

**Client components (RCC) only for interaction,** and as small as possible: a menu button, a drawer, the sign-in
cards, the command center's copy and reset buttons. Before writing one, try plain HTML: a GET `<form>` (the Booking
Bar submits `?destination=` and the route redirects) or a link needs no JavaScript. A cf component's `render.tsx` is
never a client component; if it needs one interactive bit, that bit is a client child. A deliberate exception carries
`// client: <reason>`. ACES ships some client components of its own where it needs them; the harness doesn't add
more without a reason.

## 4. Data fetching

| Where | How |
|---|---|
| Live site (server) | Server components call `services.ts` functions with `cfClient`. ACES queries Contentful fresh on each request (`no-store`), so a publish shows immediately; keep it that way for content editors demo live |
| Parallel data | Fetch independent queries together (`Promise.all`); don't chain awaits that don't depend on each other |
| Slow-changing data | Opt in to the Next cache per query (`next: { revalidate, tags }`) only when it never needs to change mid-demo (rare); `/api/revalidate` clears paths |
| External systems | Read the mock module directly on the server (`hotelById`), and serve the same data at `/api/mock/<system>` for the story ("this comes from the hotel system") |
| Draft Mode / Live Preview | `preview.tsx` / `client.tsx` fetch with the preview client and `useContentfulLiveUpdates`; the only place content is fetched in the browser |
| Never | Fetching content in a client component on the live site; fetching in `render.tsx`; secrets or the management token in anything `NEXT_PUBLIC_` or client-side |

## 5. Performance

- The largest image above the fold loads first: `priority` on the hero image and the header logo. The rest stays lazy.
- Fonts: variable Google fonts without weight lists (one file per family); `display: "block"` for heading and
  display faces, `"swap"` for body.
- No layout jumps: reserve image space (aspect ratio or fill), no content that appears after hydration on the live
  site. If a load looks like it pops in, record a throttled filmstrip and fix the cause.

## 6. Clean code

- One component per file; files short enough to read; props typed (no `any` except at a GraphQL boundary, with a
  scoped `eslint-disable` that says why).
- No dead code, no commented-out code, no TODOs left in a handed-off demo.
- Comments say why, not what. Each file starts with one line on what it is when its role isn't obvious from the path.
- Semantic tokens and `data-slot` hooks only: no hex in TSX, no parallel class systems.
- Formatting and lint: `pnpm exec prettier --write` on what you touched; `pnpm lint` has no errors.

## Checks

- Gate `rsc`: fails on a `"use client"` file the demo added without hooks, handlers or browser APIs.
- Gate `structure`: fails on component files inside `src/app` (anything that isn't a route file).
- Gate `typecheck`, `lint`, `build`, and the Playwright specs as before.
