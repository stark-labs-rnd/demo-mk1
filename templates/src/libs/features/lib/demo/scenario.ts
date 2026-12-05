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
  trigger?: { how: string; url: string };
  channels?: Record<string, string>;
}

export const scenario = raw as unknown as {
  brand: string;
  login: boolean;
  personas: DemoPersona[];
  scenarios: DemoScenario[];
};

export const personaByKey = (key?: string | null) => scenario.personas.find((p) => p.key === key);

/** Cookies the demo uses. ctfl-opt-aid is the Optimization SDK's visitor id. */
export const VISITOR_COOKIE = "ctfl-opt-aid";
export const PERSONA_COOKIE = "demo-persona";
