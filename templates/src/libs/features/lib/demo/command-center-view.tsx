"use client";

import { useEffect, useState } from "react";
import NextLink from "next/link";

import { currentLocationKey, currentPersonaKey, loginAs, resetVisitor, setLocation } from "./client";
import type { CcLink, CcScenario, CommandCenterData } from "./command-center";
import { locationByKey, personaByKey, scenario } from "./scenario";

/**
 * /command-center (client part): links shown with the current origin (localhost or the deployed URL), each
 * copyable as an absolute URL; Reset visitor and Sign in as <persona> work from here. Neutral styling from
 * semantic tokens so it reads the same on any skin. Style hooks: [data-slot^="command-center"].
 */
export const CommandCenterView = ({ data }: { data: CommandCenterData }) => {
  const [origin, setOrigin] = useState("");
  const [persona, setPersona] = useState<string | undefined>();
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setOrigin(window.location.origin);
    setPersona(currentPersonaKey());
  }, []);
  const who = personaByKey(persona);

  const abs = (l: CcLink) => (l.site ? `${origin}${l.url}` : l.url);
  const copy = async (l: CcLink) => {
    await navigator.clipboard.writeText(abs(l));
    setCopied(l.url);
    setTimeout(() => setCopied(null), 1500);
  };
  const act = (fn: () => Promise<void>) => async () => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  // Plain render helpers (not components), so nothing is created during render.
  const link = (l: CcLink) => (
    <li
      key={l.label + l.url}
      data-slot="command-center-link"
      className="flex flex-wrap items-baseline gap-x-3 gap-y-1"
    >
      <a
        href={l.url}
        target={l.site ? undefined : "_blank"}
        rel={l.site ? undefined : "noopener noreferrer"}
        className="font-medium underline underline-offset-2"
      >
        {l.label}
      </a>
      <code className="text-muted text-xs break-all">
        {l.site ? `${origin}${l.url}` : l.url}
      </code>
      <button
        type="button"
        onClick={() => copy(l)}
        className="text-muted text-xs underline"
      >
        {copied === l.url ? "Copied" : "Copy"}
      </button>
      {l.note && <span className="text-muted w-full text-xs">{l.note}</span>}
    </li>
  );

  const section = (title: string, children: React.ReactNode) => (
    <section
      key={title}
      data-slot="command-center-section"
      className="border-border rounded-lg border p-6"
    >
      <h2 className="mb-4 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );

  const scenarioCard = (s: CcScenario) => {
    const p = personaByKey(s.persona);
    return (
      <article
        key={s.key}
        data-slot="command-center-scenario"
        className="border-border flex flex-col gap-3 rounded-lg border p-5"
      >
        <div className="flex items-center gap-2">
          <span className="bg-subtle rounded px-2 py-0.5 text-xs font-semibold uppercase">
            {s.kind}
          </span>
          <strong>{s.label}</strong>
        </div>
        {s.audience && (
          <p className="text-muted text-sm">Audience: {s.audience}</p>
        )}
        {s.how && <p className="text-sm">How: {s.how}</p>}
        {s.expect && (
          <p className="text-sm">
            Shows: <em>&ldquo;{s.expect}&rdquo;</em>
          </p>
        )}
        {s.kind === "location" && (scenario.locations ?? []).length > 0 && (
          <div className="flex flex-wrap gap-2" data-slot="command-center-scenario-locations">
            {scenario.locations.map((l) => (
              <button
                key={l.key}
                type="button"
                disabled={busy}
                onClick={act(() => setLocation(l.key, "/"))}
                className={
                  l.key === s.location
                    ? "bg-inverse text-on-inverse rounded px-3 py-1.5 text-sm"
                    : "border-border rounded border px-3 py-1.5 text-sm"
                }
                data-surface={l.key === s.location ? "inverse" : undefined}
              >
                📍 {l.label}
              </button>
            ))}
          </div>
        )}
        {p && (
          <button
            type="button"
            disabled={busy}
            onClick={act(() => loginAs(p.key, "/"))}
            className="bg-inverse text-on-inverse self-start rounded px-3 py-1.5 text-sm"
            data-surface="inverse"
          >
            Sign in as {p.name}
          </button>
        )}
        {s.links.length > 0 && (
          <ul className="flex flex-col gap-2 text-sm">{s.links.map(link)}</ul>
        )}
        {s.contentful.length > 0 && (
          <p className="text-muted flex flex-wrap gap-x-3 text-xs">
            Contentful:
            {s.contentful.map((l) => (
              <a
                key={l.label}
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                {l.label}
              </a>
            ))}
          </p>
        )}
      </article>
    );
  };

  return (
    <div
      data-slot="command-center"
      data-surface="page"
      className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10"
    >
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-muted text-sm">Command center · presenter only</p>
          <h1 className="text-3xl font-semibold">{data.brand} demo</h1>
          <p className="text-muted text-sm">
            {data.slug} · {data.harness} · {data.framework}
            {data.space ? ` · space ${data.space} / ${data.environment}` : ""}
          </p>
        </div>
        <div
          data-slot="command-center-visitor"
          className="flex flex-wrap items-center gap-3 text-sm"
        >
          <span>
            {who ? (
              <>
                Signed in as <strong>{who.name}</strong>
              </>
            ) : (
              "Anonymous visitor"
            )}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={act(() => resetVisitor("/command-center"))}
            className="border-border rounded border px-3 py-1.5"
          >
            Reset visitor
          </button>
          <NextLink
            href="/"
            className="bg-inverse text-on-inverse rounded px-3 py-1.5"
            data-surface="inverse"
          >
            Open the site
          </NextLink>
        </div>
      </header>

      {data.script &&
        section(
          "Demo script",
          <div
            data-slot="command-center-script"
            className="max-w-none text-sm leading-relaxed [&_a]:underline [&_a]:underline-offset-2 [&_code]:bg-subtle [&_code]:rounded [&_code]:px-1 [&_code]:text-xs [&_h2]:mt-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mt-5 [&_h3]:mb-2 [&_h3]:text-base [&_h3]:font-semibold [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2 [&_pre]:bg-subtle [&_pre]:overflow-x-auto [&_pre]:rounded [&_pre]:p-3 [&_table]:my-2 [&_table]:w-full [&_td]:border-border [&_td]:border-t [&_td]:py-1 [&_td]:pr-3 [&_th]:py-1 [&_th]:pr-3 [&_th]:text-left [&_ul]:list-disc [&_ul]:pl-6"
            // DEMO.md is the demo's own file; markdownToHtml escapes it before adding markup.
            dangerouslySetInnerHTML={{ __html: data.script }}
          />,
        )}

      {section(
        "Scenarios",
        <div className="grid gap-4 md:grid-cols-2">
          {data.scenarios.map(scenarioCard)}
        </div>,
      )}

      {(scenario.locations ?? []).length > 0 &&
        section(
          "Visitor location (geolocation)",
          <div className="grid gap-4 md:grid-cols-4" data-slot="command-center-locations">
            {scenario.locations.map((l) => (
              <div key={l.key} className="border-border flex flex-col gap-2 rounded-lg border p-4 text-sm">
                <strong>📍 {l.label}</strong>
                {l.overview && <span>{l.overview}</span>}
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={locationByKey(currentLocationKey())?.key === l.key}
                  onClick={act(() => setLocation(l.key, "/"))}
                  className="border-border self-start rounded border px-3 py-1.5 aria-pressed:font-bold"
                >
                  Visit from {l.label.split(",")[0]}
                </button>
              </div>
            ))}
          </div>,
        )}

      {data.personas.length > 0 &&
        section(
          data.login ? "Personas (fake sign-in)" : "Personas",
          <div className="grid gap-4 md:grid-cols-3">
            {data.personas.map((p) => (
              <div
                key={p.key}
                className="border-border flex flex-col gap-2 rounded-lg border p-4 text-sm"
              >
                <strong>{p.name}</strong>
                {p.title && <span className="text-muted">{p.title}</span>}
                <code className="text-muted text-xs">
                  {Object.entries(p.traits)
                    .map(([k, v]) => `${k}=${String(v)}`)
                    .join(" · ")}
                </code>
                {p.overview && <span>{p.overview}</span>}
                <button
                  type="button"
                  disabled={busy}
                  onClick={act(() => loginAs(p.key, "/"))}
                  className="border-border self-start rounded border px-3 py-1.5"
                >
                  Sign in as {p.name.split(" ")[0]}
                </button>
              </div>
            ))}
          </div>,
        )}

      <div className="grid gap-6 md:grid-cols-2">
        {section(
          "Fake channels",
          <ul className="flex flex-col gap-2 text-sm">
            {data.channels.map(link)}
          </ul>,
        )}
        {section(
          "Pages",
          <ul className="flex flex-col gap-2 text-sm">
            {[
              ...data.pages,
              ...(data.login
                ? [{ label: "Sign in", url: "/login", site: true }]
                : []),
            ]
              .filter(
                (l, i, all) => all.findIndex((x) => x.url === l.url) === i,
              )
              .map(link)}
          </ul>,
        )}
        {data.extra.length > 0 &&
          section(
            "More",
            <ul className="flex flex-col gap-2 text-sm">
              {data.extra.map(link)}
            </ul>,
          )}
        {data.contentful.length > 0 &&
          section(
            "Contentful",
            <ul className="flex flex-col gap-2 text-sm">
              {data.contentful.map(link)}
            </ul>,
          )}
        {data.deployment.length > 0 &&
          section(
            "Environments",
            <ul className="flex flex-col gap-2 text-sm">
              {data.deployment.map(link)}
            </ul>,
          )}
      </div>
    </div>
  );
};
