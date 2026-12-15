import "server-only";

import crypto from "node:crypto";

import demoScript from "../../../../../DEMO.md" with { type: "text" };
import pagesJson from "../../../../../qa/pages.json";
import stateJson from "../../../../../.harness.json";
import { markdownToHtml } from "./markdown";
import { scenario } from "./scenario";

/**
 * Data for /command-center, the presenter's home base: every scenario with its trigger and UTM links, the
 * fake channels, personas, pages, Contentful shortcuts and the deployment. Built from demo/scenario.json,
 * .harness.json and qa/pages.json, so it stays right as the demo changes. Added by Demo MK I.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
const state = stateJson as any;
const raw = scenario as any;

/** Same ids the seed scripts use (scripts/demo/lib.mjs → stableId / idOf). */
const stableId = (key: string) =>
  crypto
    .createHash("sha1")
    .update(`${state.slug}:${key}`)
    .digest("hex")
    .slice(0, 22);
const idOf = (contentType: string, key: string) =>
  stableId(`${contentType}:${key}`);
const ref = (typeKey: string) =>
  idOf(
    typeKey.slice(0, typeKey.indexOf(":")),
    typeKey.slice(typeKey.indexOf(":") + 1),
  );

export interface CcLink {
  label: string;
  url: string;
  note?: string;
  /** Relative to the site: shown with the current origin, copyable as an absolute URL. */
  site?: boolean;
}

export interface CcScenario {
  key: string;
  kind: string;
  label: string;
  audience?: string;
  how?: string;
  expect?: string;
  persona?: string;
  /** Location scenario: the demo location key its trigger uses (highlighted on the card). */
  location?: string;
  links: CcLink[];
  contentful: CcLink[];
}

export interface CommandCenterData {
  brand: string;
  slug: string;
  harness?: string;
  framework?: string;
  port?: number;
  space?: string;
  environment: string;
  scenarios: CcScenario[];
  personas: {
    key: string;
    name: string;
    title?: string;
    overview?: string;
    avatar?: string;
    traits: Record<string, unknown>;
  }[];
  login: boolean;
  channels: CcLink[];
  pages: CcLink[];
  extra: CcLink[];
  contentful: CcLink[];
  deployment: CcLink[];
  /** DEMO.md (the actions-only run sheet) as HTML. */
  script: string;
}

export const getCommandCenter = (): CommandCenterData => {
  const env = state.environment || "master";
  const cf = state.space
    ? `https://app.contentful.com/spaces/${state.space}/environments/${env}`
    : undefined;
  const entry = (id: string) => (cf ? `${cf}/entries/${id}` : "");
  const list = (contentType: string) =>
    cf ? `${cf}/entries?contentTypeId=${contentType}` : "";

  const scenarios: CcScenario[] = (raw.scenarios ?? []).map((s: any) => {
    const links: CcLink[] = [];
    if (s.kind === "outbound" && s.channels) {
      for (const [channel, url] of Object.entries(
        s.channels as Record<string, string>,
      )) {
        links.push({
          label: `${channel[0].toUpperCase()}${channel.slice(1)} link (UTM)`,
          url,
          site: true,
          note: "Lands on Home with the campaign",
        });
      }
      links.push({
        label: "Fake social post",
        url: "/demo/social.html",
        site: true,
      });
      links.push({ label: "Fake email", url: "/demo/email.html", site: true });
    } else if (s.trigger?.url && s.kind !== "location") {
      // A location scenario's trigger is the location switch (its own buttons on the card), never a link.
      links.push({
        label:
          s.kind === "intent"
            ? "Open the intent page, then go Home"
            : "Trigger",
        url: s.trigger.url,
        site: true,
      });
    }
    if (s.expect?.path && !links.some((l) => l.url === s.expect.path))
      links.push({ label: "Where to look", url: s.expect.path, site: true });

    const contentful: CcLink[] = [];
    if (cf && s.kind !== "abtest")
      contentful.push({
        label: "Audience",
        url: entry(idOf("nt_audience", s.key)),
      });
    for (const [baselineKey, variant] of Object.entries(s.variants ?? {}) as [
      string,
      any,
    ][]) {
      const baselineRef = raw.baselines?.[baselineKey];
      if (!cf || !baselineRef) continue;
      // Keys as seed-optimization.mjs creates them.
      const contentType = variant.contentType ?? baselineRef.split(":")[0];
      contentful.push({
        label: s.kind === "abtest" ? "Experiment" : "Experience",
        url: entry(idOf("nt_experience", `${s.key}--${baselineKey}`)),
      });
      contentful.push({
        label: `Variant (${baselineKey})`,
        url: entry(idOf(contentType, `${baselineKey}--${s.key}`)),
      });
      contentful.push({
        label: `Baseline (${baselineKey})`,
        url: entry(ref(baselineRef)),
      });
    }

    const a = s.audience ?? {};
    const audience =
      a.description ??
      (a.trait
        ? `Trait ${a.trait.key} = ${a.trait.value}`
        : a.locations
          ? `${a.locations.key ?? "region"} is ${a.locations.values.join(" or ")}`
          : a.utmCampaign
          ? `utm_campaign = ${a.utmCampaign}`
          : s.kind === "abtest"
            ? "All visitors, 50/50"
            : undefined);
    const expect =
      s.expect?.text ??
      (s.expectAny?.texts ? s.expectAny.texts.join(" or ") : undefined);
    return {
      key: s.key,
      kind: s.kind,
      label: s.label,
      audience,
      how: s.trigger?.how ?? s.hypothesis,
      expect,
      persona: s.persona,
      location: s.trigger?.location,
      links,
      contentful,
    };
  });

  const pages: CcLink[] = ((pagesJson as any).pages as string[])
    .filter((p) => !p.startsWith("/demo/") && p !== "/command-center")
    .map((p) => ({ label: p === "/" ? "Home" : p, url: p, site: true }));

  const contentful: CcLink[] = cf
    ? [
        {
          label: "Space home",
          url:
            cf.replace(/\/environments\/[^/]+$/, "") +
            `/environments/${env}/home`,
        },
        { label: "Pages", url: list("page") },
        ...(raw.baselines?.hero
          ? [
              {
                label: "Home hero (baseline)",
                url: entry(ref(raw.baselines.hero)),
              },
            ]
          : []),
        ...(raw.authoring?.editTarget?.entry
          ? [
              {
                label: "Live Preview edit target",
                url: entry(ref(raw.authoring.editTarget.entry)),
                note: raw.authoring.editTarget.demoEdit
                  ? `${raw.authoring.editTarget.demoEdit.field} → "${raw.authoring.editTarget.demoEdit.to}"`
                  : undefined,
              },
            ]
          : []),
        ...(raw.authoring?.draft?.entry
          ? [
              {
                label: "Build-it-live draft",
                url: entry(ref(raw.authoring.draft.entry)),
              },
            ]
          : []),
        { label: "Audiences", url: list("nt_audience") },
        { label: "Experiences", url: list("nt_experience") },
        { label: "Dynamic Tags", url: list("nt_mergetag") },
        {
          label: "Live Preview settings",
          url:
            cf.replace(/\/environments\/[^/]+$/, "") +
            "/settings/content_preview",
        },
      ]
    : [];

  const d = state.deployment ?? {};
  const deployment: CcLink[] = [
    ...(state.port
      ? [{ label: "Local", url: `http://localhost:${state.port}` }]
      : []),
    ...(d.vercel?.url
      ? [
          {
            label: `Live (${d.vercel.exposure ?? "Vercel"})`,
            url: d.vercel.url,
          },
        ]
      : []),
    ...(d.git?.url
      ? [{ label: `Repo (${d.git.visibility ?? "GitHub"})`, url: d.git.url }]
      : []),
  ];

  return {
    brand: raw.brand,
    slug: state.slug,
    harness: state.harness,
    framework: state.framework,
    port: state.port,
    space: state.space,
    environment: env,
    scenarios,
    personas: raw.personas ?? [],
    login: Boolean(raw.login),
    channels: [
      { label: "Fake social post", url: "/demo/social.html", site: true },
      { label: "Fake email", url: "/demo/email.html", site: true },
    ],
    pages,
    extra: (raw.commandCenter?.links ?? []).map((l: CcLink) => ({
      ...l,
      site: l.url.startsWith("/"),
    })),
    contentful,
    deployment,
    script: markdownToHtml(String(demoScript)),
  };
};
