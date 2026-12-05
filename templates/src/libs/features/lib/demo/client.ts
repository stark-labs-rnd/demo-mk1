"use client";

import { PERSONA_COOKIE } from "./scenario";

/** Client helpers for the Demo panel and /login. */

export const currentPersonaKey = () =>
  typeof document === "undefined"
    ? undefined
    : document.cookie.split("; ").find((c) => c.startsWith(`${PERSONA_COOKIE}=`))?.split("=")[1];

/** Forget the Optimization visitor everywhere (cookies via the route, storage here), then go home clean. */
export const resetVisitor = async (to = "/") => {
  await fetch("/api/demo/visitor", { method: "POST", body: JSON.stringify({ action: "reset" }) });
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && /^__(ctfl_opt|nt)_/.test(k)) localStorage.removeItem(k);
    }
    sessionStorage.clear();
  } catch {}
  window.location.assign(to);
};

export const loginAs = async (persona: string, to = "/") => {
  const res = await fetch("/api/demo/visitor", {
    method: "POST",
    body: JSON.stringify({ action: "login", persona, path: window.location.pathname }),
  });
  if (!res.ok) throw new Error("Login failed");
  window.location.assign(to);
};
