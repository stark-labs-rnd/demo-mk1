/**
 * Typed view of demo/scenario.json for the site (Demo panel, /login).
 * Added by Demo MK I; this project owns it.
 */
import raw from "../../../../../demo/scenario.json";

export interface DemoPersona {
  key: string;
  name: string;
  firstName: string;
  title?: string;
  avatar?: string;
  overview?: string;
  traits: Record<string, string | number | boolean>;
}

export interface DemoScenario {
  key: string;
  kind: "persona" | "intent" | "outbound" | "abtest" | string;
  label: string;
  persona?: string;
  /** url: where the presenter goes (persona, intent); location: the demo location key (location scenarios). */
  trigger?: { how: string; url?: string; location?: string };
  channels?: Record<string, string>;
}

/** A demo visitor location (geolocation scenario): what the location switch sends to the profile. */
export interface DemoLocation {
  key: string;
  label: string;
  overview?: string;
  /** Whether the geolocation audience should match this location (qa/optimization.spec.ts checks it). */
  inAudience?: boolean;
  location: {
    city?: string;
    region?: string;
    regionCode?: string;
    country?: string;
    countryCode?: string;
    continent?: string;
    timezone?: string;
    coordinates?: { latitude: number; longitude: number };
  };
}

export const scenario = raw as unknown as {
  brand: string;
  login: boolean;
  personas: DemoPersona[];
  locations: DemoLocation[];
  scenarios: DemoScenario[];
};

export const personaByKey = (key?: string | null) => scenario.personas.find((p) => p.key === key);
export const locationByKey = (key?: string | null) => (scenario.locations ?? []).find((l) => l.key === key);

/** Cookies the demo uses. ctfl-opt-aid is the Optimization SDK's visitor id. */
export const VISITOR_COOKIE = "ctfl-opt-aid";
export const PERSONA_COOKIE = "demo-persona";
/** The demo location the visitor picked (label only; the location itself lives in the profile). */
export const LOCATION_COOKIE = "demo-location";
