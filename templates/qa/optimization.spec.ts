import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * Each scenario in demo/scenario.json: fresh visitor → trigger → Home shows the variant.
 * Personas log in through /api/demo/visitor; intent visits the trigger page; outbound
 * lands with the UTM URL; the A/B test renders one of its two texts.
 */
const S = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "../demo/scenario.json"), "utf8"));

// Each test gets a new browser context (empty storage), so a fresh visitor only needs no cookies. Never open a site
// page here: its Optimization SDK keeps running and can write its own ctfl-opt-aid after the test's API login, so the
// variant intermittently doesn't show (LifeLabs finding 8).
const fresh = async (page: Page) => {
  await page.goto("about:blank");
  await page.context().clearCookies();
};

// The server reads the profile on the next request; give the Experience API a moment and reload until it shows.
const expectOnHome = async (page: Page, url: string, text: string) => {
  await expect(async () => {
    await page.goto(url, { waitUntil: "networkidle" });
    await expect(page.getByText(text, { exact: false }).first()).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
};

test.describe.configure({ mode: "serial" });

// Geolocation demos locate every visitor from their real IP, so a "fresh" presenter inside the audience would see
// the variant. Pin a place outside every audience (inAudience: false) to make the baseline deterministic.
const outside = (S.locations ?? []).find((l: { inAudience?: boolean }) => l.inAudience === false);

test("baseline: a fresh visitor sees no variant", async ({ page }) => {
  await fresh(page);
  if (outside) await page.request.post("/api/demo/visitor", { data: { action: "location", location: outside.key, path: "/" } });
  await page.goto("/");
  for (const sc of S.scenarios) {
    if (sc.expect?.text) await expect(page.getByText(sc.expect.text, { exact: false })).toHaveCount(0);
  }
});

for (const sc of S.scenarios) {
  test(`${sc.kind}: ${sc.label}`, async ({ page }, info) => {
    await fresh(page);
    if (sc.kind === "persona") {
      const res = await page.request.post("/api/demo/visitor", { data: { action: "login", persona: sc.persona, path: "/login" } });
      expect(res.ok(), "fake login").toBe(true);
      await expectOnHome(page, "/", sc.expect.text);
    } else if (sc.kind === "location") {
      // Geolocation: the Demo panel's location switch sets the profile location (aces.config.ts location: "profile").
      const res = await page.request.post("/api/demo/visitor", { data: { action: "location", location: sc.trigger.location, path: "/" } });
      expect(res.ok(), "set location").toBe(true);
      await expectOnHome(page, "/", sc.expect.text);
      // Every geo baseline on Home swaps: services, news and the nav.
      for (const v of Object.values(sc.variants) as { fields: Record<string, unknown> }[]) {
        const t = (v.fields.heading ?? v.fields.title) as string | undefined;
        if (t) await expect(page.getByText(t, { exact: true }).first(), t).toBeAttached();
      }
    } else if (sc.kind === "intent") {
      await page.goto(sc.trigger.url, { waitUntil: "networkidle" });
      await page.waitForTimeout(1500); // page event reaches the profile
      await expectOnHome(page, "/", sc.expect.text);
    } else if (sc.kind === "outbound") {
      await expectOnHome(page, sc.expect.path, sc.expect.text);
      await expectOnHome(page, "/", sc.expect.text); // sticks after the UTM is gone
    } else if (sc.kind === "abtest") {
      await page.goto(sc.expectAny.path, { waitUntil: "networkidle" });
      const found = await Promise.all(sc.expectAny.texts.map((t: string) => page.getByText(t, { exact: false }).count()));
      expect(found.some((n) => n > 0), `one of ${sc.expectAny.texts.join(" / ")}`).toBe(true);
    } else if (sc.expect?.path && sc.expect?.text) {
      await expectOnHome(page, sc.expect.path, sc.expect.text);
    }
    await page.screenshot({ path: info.outputPath(`${sc.key}.png`), fullPage: true });
  });
}

// Real geolocation: a new visitor is located before the first render (src/proxy.ts → geo.ts), so the profile has a
// location without touching the Demo panel. The proxy marks it with the aces-geo cookie = the visitor id.
test("location: a fresh visitor is geolocated on the first page view", async ({ page }) => {
  test.skip(!S.scenarios.some((s: { kind: string }) => s.kind === "location"), "no geolocation scenario");
  await page.context().clearCookies();
  await page.goto("/", { waitUntil: "networkidle" });
  const cookies = Object.fromEntries((await page.context().cookies()).map((c) => [c.name, c.value]));
  expect(cookies["ctfl-opt-aid"], "visitor id").toBeTruthy();
  expect(cookies["aces-geo"], "geolocated before render (apply rules/reference/real-geolocation.patch)").toBe(cookies["ctfl-opt-aid"]);
});

// Every demo location says whether the geo audience should match it (`inAudience`): the ones inside get the
// variant, the ones outside keep the baseline. Proves each OR'd value of the rule, and that nothing else matches.
// A demo can have several location scenarios (one per province or region): each place expects the scenario whose
// audience holds its value for the audience's location key (LifeLabs: Ontario and BC).
type Geo = { kind: string; expect: { text: string }; audience: { name: string; locations?: { key: string; values: string[] } } };
const geos = S.scenarios.filter((s: Geo) => s.kind === "location") as Geo[];
const geo = geos[0];
for (const l of (S.locations ?? []) as { key: string; label: string; inAudience?: boolean; location?: Record<string, string> }[]) {
  if (!geo || l.inAudience === undefined) continue;
  const own = geos.find((g) => g.audience.locations && g.audience.locations.values.includes(l.location?.[g.audience.locations.key] ?? "")) ?? geo;
  test(`location: ${l.key}`, async ({ page }) => {
    await fresh(page);
    const res = await page.request.post("/api/demo/visitor", { data: { action: "location", location: l.key, path: "/" } });
    expect(res.ok(), "set location").toBe(true);
    const matched = (await res.json()).audiences.length > 0;
    expect(matched, `${l.label} ${l.inAudience ? "is" : "is not"} in "${own.audience.name}"`).toBe(l.inAudience);
    if (l.inAudience) await expectOnHome(page, "/", own.expect.text);
    else {
      await page.goto("/", { waitUntil: "networkidle" });
      for (const g of geos) await expect(page.getByText(g.expect.text)).toHaveCount(0);
    }
  });
}
