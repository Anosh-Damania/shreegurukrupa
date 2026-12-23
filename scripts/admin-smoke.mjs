/**
 * Dev/QA probe for the CMS: signs in, visits every admin screen, checks for errors and
 * captures screenshots into `.scratch/admin/`.
 *
 *   node scripts/admin-smoke.mjs [baseUrl=http://localhost:3000]
 */
import { chromium } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:3000";
const outDir = ".scratch/admin";
mkdirSync(outDir, { recursive: true });
const email = process.env.ADMIN_EMAIL ?? "admin@srigurukripa.test";
const password = process.env.ADMIN_PASSWORD ?? "Gurukripa!Studio2026";

const candidates = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];
const executablePath = candidates.find((c) => existsSync(c));
const browser = await chromium.launch(executablePath ? { executablePath } : {});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`console: ${m.text()}`);
});

// 1. Sign in.
await page.goto(`${base}/admin`, { waitUntil: "networkidle" });
console.log("logged out redirect ->", page.url());
await page.fill("#email", email);
await page.fill("#password", password);
await Promise.all([page.waitForURL(`${base}/admin`, { timeout: 20000 }), page.click('button[type="submit"]')]);
console.log("signed in ->", page.url());
await page.screenshot({ path: `${outDir}/dashboard.png`, fullPage: true });

// 2. Collections.
await page.goto(`${base}/admin/collections`, { waitUntil: "networkidle" });
await page.screenshot({ path: `${outDir}/collections.png`, fullPage: true });
const treeLink = page.locator('a[href^="/admin/collections/"]').first();
const treeHref = await treeLink.getAttribute("href");
await page.goto(`${base}${treeHref}`, { waitUntil: "networkidle" });
await page.screenshot({ path: `${outDir}/tree.png`, fullPage: true });
const nodeLink = page.locator('a[href^="/admin/collections/node/"]:not([href*="/new"])').first();
const nodeHref = await nodeLink.getAttribute("href");
await page.goto(`${base}${nodeHref}`, { waitUntil: "networkidle" });
await page.screenshot({ path: `${outDir}/node-edit.png`, fullPage: true });
await page.goto(`${base}/admin/collections/node/new?treeId=${treeHref.split("/").pop()}`, { waitUntil: "networkidle" });
await page.screenshot({ path: `${outDir}/node-new.png`, fullPage: true });

// 3. Cards.
await page.goto(`${base}/admin/cards`, { waitUntil: "networkidle" });
await page.screenshot({ path: `${outDir}/cards.png`, fullPage: true });
const cardLink = page.locator('a[href^="/admin/cards/"]:not([href*="/new"])').first();
const cardHref = await cardLink.getAttribute("href");
await page.goto(`${base}${cardHref}`, { waitUntil: "networkidle" });
await page.screenshot({ path: `${outDir}/card-edit.png`, fullPage: true });

// 4. Media.
await page.goto(`${base}/admin/media`, { waitUntil: "networkidle" });
await page.screenshot({ path: `${outDir}/media.png`, fullPage: true });

// 5. Settings & users.
await page.goto(`${base}/admin/settings`, { waitUntil: "networkidle" });
await page.screenshot({ path: `${outDir}/settings.png`, fullPage: true });
await page.goto(`${base}/admin/users`, { waitUntil: "networkidle" });
await page.screenshot({ path: `${outDir}/users.png`, fullPage: true });

// 6. Mobile dashboard.
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, storageState: await context.storageState() });
const mp = await mobile.newPage();
await mp.goto(`${base}/admin`, { waitUntil: "networkidle" });
await mp.screenshot({ path: `${outDir}/dashboard-mobile.png`, fullPage: true });

console.log(errors.length ? `ERRORS:\n${errors.join("\n")}` : "No console/page errors.");
await browser.close();
