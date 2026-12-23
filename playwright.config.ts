import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
import { loadEnv } from "./e2e/env";

loadEnv();

/**
 * End-to-end tests run against a real server (the already-running dev server by default,
 * or `E2E_BASE_URL`). Set `E2E_FRESH=1` to let Playwright start `npm run dev` itself.
 *
 * The suite is *destructive to its own fixtures only*: it creates uniquely named
 * collections/pages/cards and cleans them up through the CMS UI.
 */

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

const browserCandidates = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter((p): p is string => Boolean(p));

const executablePath = browserCandidates.find((p) => existsSync(p));

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  globalTeardown: "./e2e/global-teardown.ts",
  use: {
    baseURL,
    // Keep DOM snapshots/source on failure for debugging, but skip the continuous
    // screencast frames: on Windows they intermittently stay locked when the context
    // closes, turning a passing test into an EBUSY cleanup error.
    trace: { mode: "retain-on-failure", screenshots: false, snapshots: true, sources: true },
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Use the system Chrome when available so no browser download is required.
        ...(executablePath ? { launchOptions: { executablePath } } : {}),
      },
    },
  ],
  webServer: process.env.E2E_FRESH
    ? {
        command: "npm run dev",
        url: baseURL,
        reuseExistingServer: false,
        timeout: 120_000,
      }
    : undefined,
});
