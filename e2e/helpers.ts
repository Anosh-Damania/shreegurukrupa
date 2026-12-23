import { expect, type Page } from "@playwright/test";

export const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@srigurukripa.test";
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "Gurukripa!Studio2026";

/** A slug-safe unique suffix so parallel/repeated runs never collide with seed data. */
export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Collect browser console errors and uncaught page errors for the lifetime of a page. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

/**
 * Sign in through the real login form. By default lands on the dashboard; pass
 * `destination` (a path such as "/admin/settings") to return to a deep link instead.
 */
export async function login(page: Page, destination = "/admin"): Promise<void> {
  if (!page.url().includes("/admin/login")) await page.goto("/admin/login");
  await page.fill("#email", ADMIN_EMAIL);
  await page.fill("#password", ADMIN_PASSWORD);
  await Promise.all([
    page.waitForURL((url) => url.pathname === destination.split("?")[0], { timeout: 30_000 }),
    page.click('button[type="submit"]'),
  ]);
}

/** The first "signed out" redirect goes to /admin/login (optionally with ?next=). */
export async function expectLoginRedirect(page: Page, path = "/admin"): Promise<void> {
  await page.goto(path);
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(page.locator("#email")).toBeVisible();
}

/** Assert the page body contains no e-commerce controls (the site is a showcase). */
export async function expectNoCommerceAffordances(page: Page): Promise<void> {
  const body = page.locator("body");
  for (const label of [/add to (bag|cart|basket)/i, /buy now/i, /checkout/i, /shopping bag/i]) {
    expect(await body.innerText()).not.toMatch(label);
  }
}

/** First option value of a <select> whose text matches `label`. */
export async function optionValue(select: import("@playwright/test").Locator, label: string | RegExp): Promise<string> {
  const option = select.locator("option", { hasText: label }).first();
  const value = await option.getAttribute("value");
  if (!value) throw new Error(`No option matching ${label}`);
  return value;
}
