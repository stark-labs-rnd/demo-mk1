import "server-only";

import { optimizationSettings } from "@aces/optimization/config";

import type { DemoLocation, DemoPersona } from "./scenario";

/**
 * Sends an identify event for a fake login to the visitor's Optimization
 * profile (Experience API v3), the same call the SDK makes, so trait
 * audiences match on the very next server render. Creates the profile when
 * the visitor has none yet. Returns the profile id (the ctfl-opt-aid value).
 */
export const identifyPersona = async (
  profileId: string | undefined,
  persona: DemoPersona,
  page: { path: string; url: string },
): Promise<{ profileId: string; audiences: string[] }> => {
  const { spaceId, environment, locale } = optimizationSettings;
  const now = new Date().toISOString();
  const pageProps = { title: "Login", path: page.path, url: page.url, referrer: "", search: "", query: {} };
  const event = {
    type: "identify",
    channel: "web",
    userId: persona.key,
    traits: persona.traits,
    messageId: crypto.randomUUID(),
    originalTimestamp: now,
    timestamp: now,
    sentAt: now,
    context: {
      campaign: {},
      gdpr: { isConsentGiven: true },
      library: { name: "demo-mk1-fake-login", version: "1.0.0" },
      locale,
      page: pageProps,
      userAgent: "demo-mk1",
    },
  };
  const base = `https://experience.ninetailed.co/v3/spaces/${spaceId}/environments/${environment}/profiles`;
  const url = `${base}${profileId ? `/${encodeURIComponent(profileId)}` : ""}?locale=${locale}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ events: [event] }),
    cache: "no-store",
  });
  if (res.status === 404 && profileId) return identifyPersona(undefined, persona, page); // stale/foreign visitor id
  if (!res.ok) throw new Error(`Experience API ${res.status}: ${await res.text()}`);
  const json = await res.json();
  return {
    profileId: json.data.profile.id as string,
    audiences: (json.data.profile.audiences ?? []) as string[],
  };
};

/**
 * Sets the visitor's location in their Optimization profile (geolocation
 * scenario). aces.config.ts sets optimization.location = "profile", so the API
 * never geolocates the server; the location sent here stays on the profile and
 * location audiences match on the next server render. Creates the profile when
 * the visitor has none yet. Returns the profile id and matched audiences.
 */
export const setVisitorLocation = async (
  profileId: string | undefined,
  place: DemoLocation,
  page: { path: string; url: string },
): Promise<{ profileId: string; audiences: string[] }> => {
  const { spaceId, environment, locale } = optimizationSettings;
  const now = new Date().toISOString();
  const pageProps = { title: "Location", path: page.path, url: page.url, referrer: "", search: "", query: {} };
  const event = {
    type: "page",
    channel: "web",
    messageId: crypto.randomUUID(),
    originalTimestamp: now,
    timestamp: now,
    sentAt: now,
    properties: pageProps,
    context: {
      campaign: {},
      gdpr: { isConsentGiven: true },
      library: { name: "demo-location-switch", version: "1.0.0" },
      locale,
      location: place.location,
      page: pageProps,
      userAgent: "demo",
    },
  };
  const base = `https://experience.ninetailed.co/v3/spaces/${spaceId}/environments/${environment}/profiles`;
  const url = `${base}${profileId ? `/${encodeURIComponent(profileId)}` : ""}?locale=${locale}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ events: [event], options: { features: ["location"], location: place.location } }),
    cache: "no-store",
  });
  if (res.status === 404 && profileId) return setVisitorLocation(undefined, place, page); // stale/foreign visitor id
  if (!res.ok) throw new Error(`Experience API ${res.status}: ${await res.text()}`);
  const json = await res.json();
  return {
    profileId: json.data.profile.id as string,
    audiences: (json.data.profile.audiences ?? []) as string[],
  };
};
