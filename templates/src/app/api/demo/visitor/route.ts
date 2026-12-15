import { NextResponse, type NextRequest } from "next/server";

import {
  LOCATION_COOKIE,
  locationByKey,
  personaByKey,
  PERSONA_COOKIE,
  VISITOR_COOKIE,
} from "@aces/features/lib/demo/scenario";
import { identifyPersona, setVisitorLocation } from "@aces/features/lib/demo/visitor";

const year = 60 * 60 * 24 * 365;
const opts = { path: "/", sameSite: "lax" as const };

/**
 * Demo visitor controls (fake auth + reset). Not part of a real site.
 *   POST { action: "login", persona: "<key>" }  identify with the persona's traits
 *   POST { action: "location", location: "<key>" }  set the visitor's location (geolocation scenario)
 *   POST { action: "logout" } | { action: "reset" }  start a fresh anonymous visitor
 */
export async function POST(request: NextRequest) {
  const { action, persona: key, location: placeKey, path = "/" } = (await request.json().catch(() => ({}))) as {
    action?: string;
    persona?: string;
    location?: string;
    path?: string;
  };

  if (action === "location") {
    const place = locationByKey(placeKey);
    if (!place) return NextResponse.json({ error: "Unknown location" }, { status: 400 });
    try {
      const { profileId, audiences } = await setVisitorLocation(request.cookies.get(VISITOR_COOKIE)?.value, place, {
        path,
        url: new URL(path, request.url).toString(),
      });
      const res = NextResponse.json({ location: place.key, audiences });
      res.cookies.set(VISITOR_COOKIE, profileId, { ...opts, maxAge: year });
      res.cookies.set(LOCATION_COOKIE, place.key, { ...opts, maxAge: year });
      return res;
    } catch (error) {
      console.error("Demo location failed", error);
      return NextResponse.json({ error: "Experience API error" }, { status: 502 });
    }
  }

  if (action === "login") {
    const persona = personaByKey(key);
    if (!persona) return NextResponse.json({ error: "Unknown persona" }, { status: 400 });
    try {
      const { profileId, audiences } = await identifyPersona(request.cookies.get(VISITOR_COOKIE)?.value, persona, {
        path,
        url: new URL(path, request.url).toString(),
      });
      const res = NextResponse.json({ persona: persona.key, audiences });
      res.cookies.set(VISITOR_COOKIE, profileId, { ...opts, maxAge: year });
      res.cookies.set(PERSONA_COOKIE, persona.key, { ...opts, maxAge: year });
      return res;
    } catch (error) {
      console.error("Demo login failed", error);
      return NextResponse.json({ error: "Experience API error" }, { status: 502 });
    }
  }

  if (action === "logout" || action === "reset") {
    const res = NextResponse.json({ ok: true });
    for (const name of [VISITOR_COOKIE, PERSONA_COOKIE, LOCATION_COOKIE, "aces-opt-verified", "aces-opt-preview-overrides", "aces-geo"]) res.cookies.delete(name); // aces-geo: geolocate again
    return res;
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
