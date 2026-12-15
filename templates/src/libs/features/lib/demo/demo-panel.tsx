"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { currentLocationKey, currentPersonaKey, loginAs, resetVisitor, setLocation } from "./client";
import { locationByKey, personaByKey, scenario } from "./scenario";

/**
 * Presenter-only Demo panel (bottom-right): current persona, segment
 * shortcuts, persona switch, Reset visitor. Rendered from the root layout on
 * the live site only (Draft Mode has the Optimization preview panel).
 * Style it through [data-slot="demo-panel"] in src/styles/custom/demo.css.
 */
export const DemoPanel = () => {
  const [open, setOpen] = useState(false);
  const [persona, setPersona] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [place, setPlace] = useState<string | undefined>();
  useEffect(() => {
    setPersona(currentPersonaKey());
    setPlace(currentLocationKey());
  }, []);
  const who = personaByKey(persona);
  const where = locationByKey(place);

  const run = (fn: () => Promise<void>) => async () => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-slot="demo-panel" data-open={open} className="fixed right-4 bottom-4 z-50 text-sm">
      {open ? (
        <div className="bg-surface text-on-surface border-border w-72 rounded-lg border p-4 shadow-lg" data-surface="page">
          <div className="mb-3 flex items-center justify-between">
            <strong>Demo</strong>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close demo panel">
              ×
            </button>
          </div>

          <p className="text-muted mb-3">
            {who ? (
              <>
                Signed in as <strong>{who.name}</strong>
                {who.title ? ` · ${who.title}` : ""}
              </>
            ) : (
              "Anonymous visitor"
            )}
            {where && (
              <>
                {" · "}
                <span data-slot="demo-panel-location">📍 {where.label}</span>
              </>
            )}
          </p>

          {(scenario.locations ?? []).length > 0 && (
            <fieldset className="mb-3 flex flex-col gap-1" data-slot="demo-panel-locations">
              <legend className="mb-1 font-semibold">Visitor location</legend>
              {scenario.locations.map((l) => (
                <button
                  key={l.key}
                  type="button"
                  disabled={busy}
                  aria-pressed={l.key === place}
                  className="text-left underline aria-pressed:font-bold"
                  title={l.overview}
                  onClick={run(() => setLocation(l.key))}
                >
                  {l.label}
                </button>
              ))}
            </fieldset>
          )}

          <div className="mb-3 flex flex-col gap-1">
            {scenario.scenarios
              .filter((s) => s.trigger?.url)
              .map((s) => (
                <a key={s.key} href={s.trigger!.url} className="underline" title={s.trigger!.how}>
                  {s.label}
                </a>
              ))}
          </div>

          {!scenario.login && scenario.personas.length > 0 && (
            <div className="mb-3 flex flex-col gap-1">
              {scenario.personas.map((p) => (
                <button key={p.key} type="button" disabled={busy} className="text-left underline" onClick={run(() => loginAs(p.key))}>
                  Be {p.name}
                </button>
              ))}
            </div>
          )}

          <Link href="/command-center" className="mb-3 block font-semibold underline">
            Command center →
          </Link>

          <div className="flex gap-2">
            {who && (
              <button type="button" disabled={busy} className="border-border rounded border px-3 py-1" onClick={run(() => resetVisitor("/"))}>
                Log out
              </button>
            )}
            <button type="button" disabled={busy} className="border-border rounded border px-3 py-1" onClick={run(() => resetVisitor("/"))}>
              Reset visitor
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="bg-inverse text-on-inverse rounded-full px-4 py-2 shadow-lg"
          data-surface="inverse"
        >
          Demo{who ? ` · ${who.firstName}` : ""}
          {where ? ` · ${where.label}` : ""}
        </button>
      )}
    </div>
  );
};
