import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

/** Draft Mode / Live Preview: the preview URL Contentful uses opens Home in Draft Mode, framable by app.contentful.com. */
const envFile = path.resolve(__dirname, "../.env.local");
const secret = fs.existsSync(envFile)
  ? fs.readFileSync(envFile, "utf8").match(/^CF_PREVIEW_SECRET=(.*)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "")
  : undefined;

test("Live Preview opens Home in Draft Mode", async ({ page }, info) => {
  test.skip(!secret, "CF_PREVIEW_SECRET not set in .env.local");
  const res = await page.goto(`/api/draft/pages?slug=home&secret=${secret}&locale=en-US`, { waitUntil: "networkidle" });
  expect(res?.status()).toBeLessThan(400);
  const csp = (await page.request.get("/")).headers()["content-security-policy"] ?? "";
  expect(csp).toContain("app.contentful.com");
  const cookies = await page.context().cookies();
  expect(cookies.some((c) => c.name === "__prerender_bypass"), "draft mode cookie").toBe(true);
  // The Personalization preview panel (audience / variant switcher) loads in Draft Mode. Harness rule:
  // previewPanel stays on, in both Live Preview environments (Local and Production).
  await expect(page.locator("ctfl-opt-preview-panel"), "Personalization preview panel").toBeAttached({ timeout: 20_000 });
  await page.screenshot({ path: info.outputPath("draft-home.png"), fullPage: true });
});
