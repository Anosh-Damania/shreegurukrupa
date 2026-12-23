import { expect, test } from "@playwright/test";
import { expectNoCommerceAffordances, trackErrors } from "./helpers";

/**
 * Public-site journeys against the seeded Sri Gurukripa saree catalogue ("Silk" and "Handloom"
 * trees). These are read-only and can run against any database that has been seeded with
 * `npm run db:seed`.
 */

test.describe("public catalogue traversal", () => {
  test("home page renders hero, showcase cards and collections with no commerce affordances", async ({ page }) => {
    const errors = trackErrors(page);
    const res = await page.goto("/");
    expect(res?.status()).toBe(200);

    await expect(page).toHaveTitle(/Sri Gurukripa/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Six yards, a hundred years of craft.");
    await expect(page.locator('a[href="/silk"]').first()).toBeVisible();
    await expect(page.locator('a[href="/handloom"]').first()).toBeVisible();
    await expectNoCommerceAffordances(page);
    expect(errors).toEqual([]);
  });

  test("walks home -> tree -> cluster -> product and shows specifications and gallery", async ({ page }) => {
    const errors = trackErrors(page);

    await page.goto("/");
    await page.locator('a[href="/silk"]').first().click();
    await expect(page).toHaveURL(/\/silk$/);

    // Tree page lists clusters (scope to <main>: the mobile drawer also links to them).
    const main = page.locator("main");
    await expect(main.locator('a[href="/silk/banarasi"]').first()).toBeVisible();
    await main.locator('a[href="/silk/banarasi"]').first().click();
    await expect(page).toHaveURL(/\/silk\/banarasi$/);

    // Cluster page lists child clusters and products as cards.
    await expect(main.locator('a[href="/silk/banarasi/bridal"]').first()).toBeVisible();
    await main.locator('a[href="/silk/banarasi/bridal"]').first().click();
    await expect(page).toHaveURL(/\/silk\/banarasi\/bridal$/);

    // Leaf product page.
    const productLink = main.locator('a[href^="/silk/banarasi/bridal/"]').first();
    const productHref = await productLink.getAttribute("href");
    expect(productHref).toContain("/silk/banarasi/bridal/");
    await productLink.click();
    await expect(page).toHaveURL(new RegExp(`${productHref}$`));

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Specifications" })).toBeVisible();
    const specRows = page.locator('dl > div');
    expect(await specRows.count()).toBeGreaterThanOrEqual(2);

    // Gallery images were actually served (naturalWidth > 0). The gallery renders a mobile
    // and a desktop layout, so only consider the visible one at this viewport.
    const firstImage = page.locator("article img:visible").first();
    await expect(firstImage).toBeVisible();
    await expect
      .poll(() => firstImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBe(true);

    // Thumbnails switch the active image when there is more than one.
    const thumbs = page.locator('button[aria-label^="Show image"]');
    if ((await thumbs.count()) > 1) {
      await thumbs.nth(1).click();
      await expect(thumbs.nth(1)).toHaveAttribute("aria-pressed", "true");
    }

    // The showcase copy replaces any purchase action.
    await expect(page.getByText(/not sold online/i).first()).toBeVisible();
    await expectNoCommerceAffordances(page);

    // Breadcrumbs lead back up the tree.
    await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Banarasi", exact: true }).click();
    await expect(page).toHaveURL(/\/silk\/banarasi$/);

    expect(errors).toEqual([]);
  });

  test("listing cards advertise responsive image widths so small screens do not download full-size photos", async ({ page }) => {
    await page.goto("/silk/banarasi");
    // Listing cards lazy-load and offer a srcset of real stored widths.
    const card = page.locator('main a[href="/silk/banarasi/banarasi-katan-silk-pallu-saree"] img').first();
    await expect(card).toBeAttached();
    const srcset = await card.getAttribute("srcset");
    expect(srcset).toBeTruthy();
    const widths = [...srcset!.matchAll(/\/w\/(\d+)\s+\d+w/g)].map((m) => Number(m[1]));
    expect(widths.length).toBeGreaterThan(1);
    expect(Math.min(...widths)).toBeLessThanOrEqual(320);
    const src = await card.getAttribute("src");
    expect(src).toMatch(/\/media\/[0-9a-f-]{36}\/w\/\d+$/);
    expect(await card.getAttribute("loading")).toBe("lazy");
  });

  test("a link to a home-page section from another page lands on that section", async ({ page }) => {
    await page.goto("/handloom");
    const visit = page.locator('header a[href="/#visit"]').first();
    await expect(visit).toBeVisible();
    await visit.click();
    await expect(page).toHaveURL(/\/#visit$/);
    await expect(page.locator("#visit")).toBeInViewport();
  });

  test("unknown paths, trees and listing pages return 404 or are rejected", async ({ page, request }) => {
    const missingTree = await page.goto("/no-such-collection");
    expect(missingTree?.status()).toBe(404);
    const missingNode = await page.goto("/silk/banarasi/no-such-saree");
    expect(missingNode?.status()).toBe(404);
    expect((await request.get("/api/listing?tree=no-such-collection")).status()).toBe(404);
    // A product has no children to page through.
    expect((await request.get("/api/listing?tree=silk&path=banarasi/bridal/kashi-brocade-bridal-saree")).status()).toBe(404);
    // Malformed requests are rejected rather than crashing.
    expect((await request.get("/api/listing")).status()).toBe(400);
    expect((await request.get("/api/listing?tree=silk&kind=widget")).status()).toBe(400);
  });

  test("the listing API pages through a cluster with clamping", async ({ request }) => {
    const first = await request.get("/api/listing?tree=handloom&path=jamdani&limit=2&offset=0");
    expect(first.status()).toBe(200);
    const page1 = (await first.json()) as { items: Array<{ slug: string }>; total: number; nextOffset: number | null };
    expect(page1.total).toBe(3);
    expect(page1.items).toHaveLength(2);
    expect(page1.nextOffset).toBe(2);

    const second = await request.get("/api/listing?tree=handloom&path=jamdani&limit=2&offset=2");
    const page2 = (await second.json()) as typeof page1;
    expect(page2.items).toHaveLength(1);
    expect(page2.nextOffset).toBeNull();
    expect([...page1.items, ...page2.items].map((i) => i.slug)).toEqual(
      expect.arrayContaining(["shapla-navy-jamdani-saree", "shapla-black-jamdani-saree", "shapla-plum-jamdani-saree"]),
    );

    // Absurd limits/offsets are clamped instead of erroring.
    const huge = await request.get("/api/listing?tree=handloom&path=jamdani&limit=99999&offset=-5");
    expect(huge.status()).toBe(200);
    const clamped = (await huge.json()) as typeof page1;
    expect(clamped.items.length).toBeGreaterThan(0);
    expect(clamped.items.length).toBeLessThanOrEqual(24);

    const past = await request.get("/api/listing?tree=handloom&path=jamdani&offset=99999");
    expect(past.status()).toBe(200);
    expect(((await past.json()) as typeof page1).items).toEqual([]);
  });

  test("sitemap and robots are generated from published content only", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    const robotsText = await robots.text();
    expect(robotsText).toContain("Sitemap:");
    expect(robotsText).toContain("/admin");

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    expect(xml).toContain("/silk/banarasi/bridal/kashi-brocade-bridal-saree");
    expect(xml).not.toContain("/admin");
  });

  test("search finds products by name and links to their page", async ({ page }) => {
    await page.goto("/search");
    await page.locator('input[name="q"]').fill("jamdani");
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/search\?q=jamdani/);
    const result = page.locator('a[href*="shapla-navy-jamdani-saree"]').first();
    await expect(result).toBeVisible();
    await result.click();
    await expect(page).toHaveURL(/shapla-navy-jamdani-saree$/);
  });

  test("a search with no matches shows an empty state rather than a crash", async ({ page }) => {
    const res = await page.goto("/search?q=zzzznotathing");
    expect(res?.status()).toBe(200);
    await expect(page.getByText(/no (pieces|results|matches)|couldn.t find|nothing/i).first()).toBeVisible();
  });
});

test.describe("mobile navigation", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("drawer opens, navigates to a collection, closes, and no horizontal overflow", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/");

    await page.getByRole("button", { name: "Open menu" }).click();
    const dialog = page.getByRole("dialog", { name: "Site menu" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Silk" })).toBeVisible();

    await dialog.getByRole("link", { name: "Silk" }).click();
    await expect(page).toHaveURL(/\/silk$/);
    // Navigating closes the drawer.
    await expect(page.locator("#mobile-menu")).toHaveAttribute("aria-hidden", "true");

    // No horizontal scrollbar on the tree page at 390px.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    expect(errors).toEqual([]);
  });

  test("Escape closes the drawer", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("dialog", { name: "Site menu" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#mobile-menu")).toHaveAttribute("aria-hidden", "true");
  });
});
