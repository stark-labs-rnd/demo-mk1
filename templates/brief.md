# {{Brand Name}}

*Use this for Demo*

{{https://www.brand-domain.com/}}

## Project
- {{marketing-site | portal | product-app | …}} (names the demo `<brand>-<project>`; default marketing-site)

## Overview
- {{What the demo must show: the story, pain points, platform they're on today}}
- {{Pages or flows to copy}}

## Custom Content Types
- {{Type}}: {{what it is, example URL, which fields matter}}
    - {{External system? Mock it, then enrich in Contentful}}
- Everything else can be built with pages & articles

## Personalization/Optimization
- {{Leave empty for the default: Persona → High intent → Outbound campaign → A/B test}}
- {{Or list use cases in priority order: geolocation, behavioral, …}}

## Deployment
- {{none | git | vercel. vercel = GitHub + Vercel; add "public" for a public URL, otherwise protected. Empty = none}}

<!--
Filled by the harness at intake (not secrets, safe to commit):
demo: {{brand}}-{{project}}
space: {{space id}} / {{environment}}
target: {{path}}
harness: demo-mk1@{{version}} · framework: aces@{{version}}
-->
