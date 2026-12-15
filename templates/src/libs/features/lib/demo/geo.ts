import type { NextRequest } from "next/server";

import { optimizationSettings } from "@aces/optimization/config";

import type { DemoLocation } from "./scenario";

/** Location shape the Experience API accepts (a subset of GeoLocation). */
export type VisitorGeo = DemoLocation["location"];

const STATES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut",
  DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana",
  NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania",
  RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah",
  VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", PR: "Puerto Rico",
};

const decode = (v: string | null) => {
  if (!v) return undefined;
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
};

/**
 * The visitor's location from the host's IP geolocation headers (Vercel:
 * x-vercel-ip-*), in the shape location audiences match ("region" = state
 * name, e.g. "New Jersey"). Undefined when the host sends none (local dev).
 */
export const geoFromHeaders = (request: NextRequest): VisitorGeo | undefined => {
  const h = request.headers;
  const countryCode = h.get("x-vercel-ip-country") ?? undefined;
  if (!countryCode) return undefined;
  const regionCode = h.get("x-vercel-ip-country-region") ?? undefined;
  const lat = Number(h.get("x-vercel-ip-latitude"));
  const lon = Number(h.get("x-vercel-ip-longitude"));
  return {
    city: decode(h.get("x-vercel-ip-city")),
    region: countryCode === "US" && regionCode ? (STATES[regionCode] ?? regionCode) : regionCode,
    regionCode,
    country: countryCode === "US" ? "United States" : countryCode,
    countryCode,
    timezone: h.get("x-vercel-ip-timezone") ?? undefined,
    ...(Number.isFinite(lat) && Number.isFinite(lon) && h.get("x-vercel-ip-latitude")
      ? { coordinates: { latitude: lat, longitude: lon } }
      : {}),
  };
};

/**
 * Real geolocation for a visitor who hasn't picked a demo location (proxy.ts, rules/reference/real-geolocation.patch).
 * `geo` from the host's IP headers (Vercel) is sent as the location; without
 * it (local dev) the Experience API geolocates the caller's IP, which is the
 * dev machine, so the presenter's own location. Returns the profile id and
 * the location the profile ended up with.
 */
export const geolocateVisitor = async (
  profileId: string | undefined,
  geo: VisitorGeo | undefined,
  page: { path: string; url: string },
): Promise<{ profileId: string; location: VisitorGeo }> => {
  const { spaceId, environment, locale } = optimizationSettings;
  const now = new Date().toISOString();
  const pageProps = { title: "", path: page.path, url: page.url, referrer: "", search: "", query: {} };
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
      library: { name: "demo-geolocation", version: "1.0.0" },
      locale,
      page: pageProps,
      userAgent: "demo",
      ...(geo ? { location: geo } : {}),
    },
  };
  const base = `https://experience.ninetailed.co/v3/spaces/${spaceId}/environments/${environment}/profiles`;
  const url = `${base}${profileId ? `/${encodeURIComponent(profileId)}` : ""}?locale=${locale}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    // No options.location without geo: the API's own IP geolocation applies.
    body: JSON.stringify({ events: [event], options: { features: ["ip-enrichment", "location"], ...(geo ? { location: geo } : {}) } }),
    cache: "no-store",
    signal: AbortSignal.timeout(2500),
  });
  if (res.status === 404 && profileId) return geolocateVisitor(undefined, geo, page);
  if (!res.ok) throw new Error(`Experience API ${res.status}`);
  const json = await res.json();
  return { profileId: json.data.profile.id as string, location: json.data.profile.location as VisitorGeo };
};
