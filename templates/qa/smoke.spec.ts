import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

/** Every page in qa/pages.json: 200, no console errors, no loading skeletons left, no ACES/placeholder copy. */
const { pages } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "pages.json"), "utf8")) as { pages: string[] };

const IGNORED = [/Download the React DevTools/, /favicon/i];

for (const url of pages) {
  test(`renders ${url}`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && !IGNORED.some((r) => r.test(m.text())) && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));

    const res = await page.goto(url, { waitUntil: "networkidle" });
    expect(res?.status(), `${url} status`).toBeLessThan(400);

    const body = await page.locator("body").innerText();
    expect(body, "placeholder copy left in").not.toMatch(/\{\{|ACES Overview|Lorem ipsum/);
    if (!url.endsWith(".html")) {
      await expect(page.locator('[data-slot$="skeleton"], [data-skeleton]'), "skeletons still rendered").toHaveCount(0);
    }
    await page.screenshot({ path: info.outputPath(`${url.replace(/\W+/g, "_") || "home"}.png`), fullPage: true });
    expect(errors, "console errors").toEqual([]);
  });
}
