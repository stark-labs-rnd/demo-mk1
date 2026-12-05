"use client";

import { useState } from "react";

import { loginAs } from "./client";
import { scenario } from "./scenario";

/** Fake login: one card per persona. Style via [data-slot="login-card"]. */
export const LoginCards = () => {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {scenario.personas.map((p) => (
        <button
          key={p.key}
          type="button"
          data-slot="login-card"
          disabled={busy !== null}
          className="border-border bg-surface flex flex-col items-start gap-2 rounded-lg border p-5 text-left"
          onClick={async () => {
            setBusy(p.key);
            setError(null);
            try {
              await loginAs(p.key, "/");
            } catch {
              setError("Couldn't sign in. Is Optimization set up for this space?");
              setBusy(null);
            }
          }}
        >
          {p.avatar && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.avatar} alt="" width={56} height={56} className="rounded-full" />
          )}
          <strong>Continue as {p.name}</strong>
          {p.title && <span className="text-muted">{p.title}</span>}
          {p.overview && <span className="text-muted text-sm">{p.overview}</span>}
          {busy === p.key && <span className="text-sm">Signing in…</span>}
        </button>
      ))}
      {error && <p role="alert">{error}</p>}
    </div>
  );
};
