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

/**
 * The Personalization preview panel groups experiences by the linked audience entry's sys.id but lists audiences
 * by nt_audience_id. Unless they're equal (the Personalization app's convention), every experience shows under
 * "All Visitors". Same for experiences: nt_experience_id must be the entry id.
 */
test("Audiences and experiences use their entry id (preview panel grouping)", async ({ request }) => {
  const env = fs.existsSync(envFile) ? fs.readFileSync(envFile, "utf8") : "";
  const get = (k: string) => env.match(new RegExp(`^${k}=(.*)$`, "m"))?.[1]?.trim().replace(/^["']|["']$/g, "");
  const [space, environment, token] = [get("NEXT_PUBLIC_CF_SPACE"), get("NEXT_PUBLIC_CF_ENVIRONMENT") || "master", get("NEXT_PUBLIC_CF_PREVIEW_ACCESS_TOKEN")];
  test.skip(!space || !token, "Contentful preview settings not in .env.local");
  for (const [type, field] of [["nt_audience", "nt_audience_id"], ["nt_experience", "nt_experience_id"]] as const) {
    const res = await request.get(`https://preview.contentful.com/spaces/${space}/environments/${environment}/entries?content_type=${type}&limit=1000`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const items = ((await res.json()).items ?? []) as { sys: { id: string }; fields: Record<string, string> }[];
    const mismatched = items.filter((e) => e.fields[field] && e.fields[field] !== e.sys.id).map((e) => `${e.fields.nt_name ?? e.sys.id}`);
    expect(mismatched, `${type}: ${field} must equal the entry id`).toEqual([]);
  }
});
