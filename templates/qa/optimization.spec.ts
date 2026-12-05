import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * Each scenario in demo/scenario.json: fresh visitor → trigger → Home shows the variant.
 * Personas log in through /api/demo/visitor; intent visits the trigger page; outbound
 * lands with the UTM URL; the A/B test renders one of its two texts.
 */
const S = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../demo/scenario.json"), "utf8"));

const fresh = async (page: Page) => {
  await page.context().clearCookies();
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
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

test("baseline: a fresh visitor sees no variant", async ({ page }) => {
  await fresh(page);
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
