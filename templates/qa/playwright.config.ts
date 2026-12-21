import fs from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * Demo QA (Demo MK I). Runs against an already running site:
 *   pnpm build && pnpm start   (or let the harness gate start it)
 *   pnpm qa
 * DEMO_BASE_URL overrides the port from .harness.json.
 */
const root = path.resolve(import.meta.dirname, "..");
const state = fs.existsSync(path.join(root, ".harness.json"))
  ? JSON.parse(fs.readFileSync(path.join(root, ".harness.json"), "utf8"))
  : {};
const baseURL = process.env.DEMO_BASE_URL || `http://localhost:${state.port ?? 3000}`;

export default defineConfig({
  testDir: ".",
  outputDir: "test-results",
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  retries: 1,
  // Fail fast: when pages fail, it's almost always one shared cause (a GraphQL error, a missing env var), so stop after
  // a few instead of waiting out every page on both projects. QA_MAX_FAILURES=0 runs everything.
  maxFailures: Number(process.env.QA_MAX_FAILURES ?? 3),
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: { baseURL, screenshot: "on", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /smoke\.spec\.ts/ },
  ],
});
