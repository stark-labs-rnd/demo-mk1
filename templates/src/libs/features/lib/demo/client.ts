"use client";

import { LOCATION_COOKIE, PERSONA_COOKIE } from "./scenario";

/** Client helpers for the Demo panel and /login. */

export const currentPersonaKey = () =>
  typeof document === "undefined"
    ? undefined
    : document.cookie.split("; ").find((c) => c.startsWith(`${PERSONA_COOKIE}=`))?.split("=")[1];

export const currentLocationKey = () =>
  typeof document === "undefined"
    ? undefined
    : document.cookie.split("; ").find((c) => c.startsWith(`${LOCATION_COOKIE}=`))?.split("=")[1];

/** Put the visitor in a demo location (geolocation scenario), then reload so the server renders its variants. */
export const setLocation = async (location: string, to?: string) => {
  const res = await fetch("/api/demo/visitor", {
    method: "POST",
    body: JSON.stringify({ action: "location", location, path: window.location.pathname }),
  });
  if (!res.ok) throw new Error("Location failed");
  window.location.assign(to ?? window.location.pathname);
};

/** Forget the Optimization visitor everywhere (cookies via the route, storage here), then go home clean. */
export const resetVisitor = async (to = "/") => {
  await fetch("/api/demo/visitor", { method: "POST", body: JSON.stringify({ action: "reset" }) });
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && /^__(ctfl_opt|nt)_/.test(k)) localStorage.removeItem(k); // includes the panel's overrides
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
