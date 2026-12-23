/**
 * Dev/QA utility: capture screenshots of pages with the locally installed Chrome via
 * Playwright, optionally at several widths and in full-page mode.
 *
 *   node scripts/pageshot.mjs <url> <out-prefix> [widths=1440,390] [full=false] [height=900]
 */
import { chromium } from "playwright";
import { existsSync } from "node:fs";

const [, , url, prefix, widthsArg = "1440,390", full = "false", heightArg = "900"] = process.argv;
if (!url || !prefix) {
  console.error("Usage: node scripts/pageshot.mjs <url> <out-prefix> [widths] [full] [height]");
  process.exit(1);
}
const candidates = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];
const executablePath = candidates.find((c) => existsSync(c));
const browser = await chromium.launch(executablePath ? { executablePath } : {});
for (const width of widthsArg.split(",").map(Number)) {
  const page = await browser.newPage({ viewport: { width, height: Number(heightArg) }, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: "networkidle", timeout: 90000 });
  // Let fonts settle and trigger any lazy images by scrolling through the page once.
  await page.evaluate(async () => {
    await document.fonts.ready;
    const step = window.innerHeight;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
    // Force scroll-reveal elements visible so full-page captures include everything.
    document.querySelectorAll(".reveal").forEach((el) => el.classList.add("is-visible"));
    await new Promise((r) => setTimeout(r, 1100));
  });
  const file = `${prefix}-${width}.png`;
  await page.screenshot({ path: file, fullPage: full === "true" });
  console.log("saved", file);
  await page.close();
}
await browser.close();
