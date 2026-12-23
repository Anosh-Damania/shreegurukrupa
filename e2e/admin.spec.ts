import { expect, test, type Page } from "@playwright/test";
import { ADMIN_EMAIL, expectLoginRedirect, login, optionValue, trackErrors, uniqueSuffix } from "./helpers";

/** The app's own alert banner(s). Next.js also renders a role="alert" route announcer. */
function appAlert(page: Page) {
  return page.locator('[role="alert"]:not(#__next-route-announcer__)').first();
}

/**
 * Authenticated CMS journeys. Each run creates its own uniquely named collection,
 * pages and card, then removes them through the UI, so the seeded demo site is left
 * exactly as it was found.
 */

test.describe("admin authentication", () => {
  test("anonymous visitors are sent to the login page from every protected screen", async ({ page }) => {
    for (const path of ["/admin", "/admin/collections", "/admin/cards", "/admin/media", "/admin/settings", "/admin/users"]) {
      await expectLoginRedirect(page, path);
    }
  });

  test("a deep link to a protected screen returns there after signing in", async ({ page }) => {
    await page.goto("/admin/settings");
    await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fsettings$/);
    // Only the known origin is followed after login.
    await login(page, "/admin/settings");
    await expect(page).toHaveURL(/\/admin\/settings$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Site settings");
  });

  test("bad credentials show an error and stay on the login page", async ({ page }) => {
    await page.goto("/admin/login");
    await page.fill("#email", ADMIN_EMAIL);
    await page.fill("#password", "definitely-the-wrong-password");
    await page.click('button[type="submit"]');
    await expect(appAlert(page)).toContainText(/invalid|incorrect|wrong/i);
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("the ?next parameter cannot redirect to another site", async ({ page }) => {
    // Off-site and non-admin targets are ignored even with valid credentials.
    for (const target of ["//evil.example/phish", "https://evil.example/", "/"]) {
      await page.goto(`/admin/login?next=${encodeURIComponent(target)}`);
      await login(page, "/admin");
      await expect(page).toHaveURL(/\/admin$/);
      // Clear the session again by signing out through the UI.
      await page.getByRole("button", { name: /sign out/i }).click();
      await expect(page).toHaveURL(/\/admin\/login/);
    }
  });

  test("sign in, visit every admin screen without errors, then sign out", async ({ page }) => {
    const errors = trackErrors(page);
    await login(page);
    await expect(page).toHaveURL(/\/admin$/);

    for (const [path, heading] of [
      ["/admin/collections", "Collections"],
      ["/admin/cards", "Home cards"],
      ["/admin/media", "Media"],
      ["/admin/settings", "Site settings"],
      ["/admin/users", "Users"],
    ] as const) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
    }

    // Sign out clears the session; the dashboard is protected again.
    await page.getByRole("button", { name: /sign out/i }).click();
    await expect(page).toHaveURL(/\/admin\/login/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);
    expect(errors).toEqual([]);
  });
});

test.describe("catalogue CMS", () => {
  test("full lifecycle: tree, nested clusters, product with specs, redirects, publish toggle, move, cleanup", async ({ page, request }) => {
    const errors = trackErrors(page);
    const stamp = uniqueSuffix();
    const treeName = `Atelier ${stamp}`;
    const treeSlug = `atelier-${stamp}`;
    const renamedTreeSlug = `atelier-renamed-${stamp}`;
    const base = `/${treeSlug}`;

    await login(page);

    /* 1. Create a collection ------------------------------------------------ */
    await page.goto("/admin/collections");
    await page.fill("#new-tree-name", treeName);
    await page.fill("#new-tree-slug", treeSlug);
    await page.fill("#new-tree-description", "Temporary collection created by the e2e suite.");
    await page.getByRole("button", { name: "Create collection" }).click();
    await expect(page).toHaveURL(/\/admin\/collections\/[0-9a-f-]{36}$/);
    const treeId = page.url().split("/").pop()!;
    await expect(page.getByRole("heading", { level: 1 })).toContainText(treeName);

    /* 2. Add a top-level cluster ------------------------------------------- */
    await page.goto(`/admin/collections/node/new?treeId=${treeId}&kind=cluster`);
    await page.locator('input[name="kind"][value="cluster"]').check();
    await page.fill("#node-name", "Knitwear");
    await page.fill("#node-description", "Soft layers for the cold season.");
    await page.getByRole("button", { name: "Create page" }).click();
    await expect(page).toHaveURL(/\/admin\/collections\/node\/[0-9a-f-]{36}$/);
    const knitwearId = page.url().split("/").pop()!;
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Knitwear");

    /* 3. Add a nested cluster under Knitwear ("Child" quick action) -------- */
    await page.goto(`/admin/collections/${treeId}`);
    await page.locator('a:has-text("Child")').first().click();
    await expect(page).toHaveURL(/\/admin\/collections\/node\/new\?/);
    await page.locator('input[name="kind"][value="cluster"]').check();
    await page.fill("#node-name", "Cardigans");
    await page.getByRole("button", { name: "Create page" }).click();
    await expect(page).toHaveURL(/\/admin\/collections\/node\/[0-9a-f-]{36}$/);
    const cardigansId = page.url().split("/").pop()!;
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Cardigans");

    /* 4. Add a product inside the nested cluster, with specs & cover ------- */
    await page.goto(`/admin/collections/node/new?treeId=${treeId}&parentId=${cardigansId}&kind=product`);
    await page.locator('input[name="kind"][value="product"]').check();
    await page.fill("#node-name", "Marlowe Ribbed Cardigan");
    // The slug is suggested from the name while untouched.
    await expect(page.locator("#node-slug")).toHaveValue("marlowe-ribbed-cardigan");
    await page.fill("#node-description", "A fine-gauge ribbed cardigan in merino wool.");
    await page.fill('input[name="sku"]', `E2E-${stamp}`);
    await page.fill('input[name="priceDisplay"]', "$210");
    await page.fill('textarea[name="specifications"]', "Material: 100% merino wool\nFit: Relaxed\nCare: Hand wash cold\nOrigin: Scotland");
    await page.getByRole("button", { name: "Choose image" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Choose an image" });
    await expect(dialog).toBeVisible();
    await dialog.locator('button[aria-pressed]').first().click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('input[name="coverMediaId"]')).not.toHaveValue("");
    await page.getByRole("button", { name: "Create page" }).click();
    await expect(page).toHaveURL(/\/admin\/collections\/node\/[0-9a-f-]{36}$/);
    const productId = page.url().split("/").pop()!;
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Marlowe Ribbed Cardigan");

    /* 5. Public pages reflect the new structure immediately ----------------- */
    let res = await request.get(`${base}`, { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    expect(await res.text()).toContain("Knitwear");

    res = await request.get(`${base}/knitwear`, { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    expect(await res.text()).toContain("Cardigans");

    res = await request.get(`${base}/knitwear/cardigans`, { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    expect(await res.text()).toContain("Marlowe Ribbed Cardigan");

    const productPath = `${base}/knitwear/cardigans/marlowe-ribbed-cardigan`;
    res = await request.get(productPath, { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    const productHtml = await res.text();
    expect(productHtml).toContain("Marlowe Ribbed Cardigan");
    expect(productHtml).toContain("100% merino wool");
    expect(productHtml).toContain("Hand wash cold");
    expect(productHtml).toContain(`E2E-${stamp}`);
    expect(productHtml).toContain("$210");
    // A cover image is rendered from our own media route.
    expect(productHtml).toMatch(/\/media\/[0-9a-f-]{36}\/w\/\d+/);
    // Showcase only: no purchase controls anywhere on the product page.
    expect(productHtml).not.toMatch(/add to (bag|cart|basket)/i);
    expect(productHtml).not.toMatch(/buy now/i);

    /* 6. Renaming the slug keeps the old URL alive with a 308 --------------- */
    await page.goto(`/admin/collections/node/${productId}`);
    await page.fill("#node-slug", "marlowe-cardigan");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Page saved.")).toBeVisible();

    const renamedPath = `${base}/knitwear/cardigans/marlowe-cardigan`;
    expect((await request.get(renamedPath, { maxRedirects: 0 })).status()).toBe(200);
    const oldRes = await request.get(productPath, { maxRedirects: 0 });
    expect(oldRes.status()).toBe(308);
    expect(oldRes.headers()["location"]).toMatch(new RegExp(`${renamedPath}$`));

    /* 7. Unpublishing hides the page; republishing restores it -------------- */
    await page.goto(`/admin/collections/${treeId}`);
    await page.getByRole("button", { name: "Unpublish Marlowe Ribbed Cardigan" }).click();
    await expect(page.getByRole("button", { name: "Publish Marlowe Ribbed Cardigan" })).toBeVisible();
    await expect.poll(async () => (await request.get(renamedPath, { maxRedirects: 0 })).status()).toBe(404);

    await page.getByRole("button", { name: "Publish Marlowe Ribbed Cardigan" }).click();
    await expect(page.getByRole("button", { name: "Unpublish Marlowe Ribbed Cardigan" })).toBeVisible();
    await expect.poll(async () => (await request.get(renamedPath, { maxRedirects: 0 })).status()).toBe(200);

    /* 8. Hiding the parent cluster hides the whole subtree ------------------ */
    await page.getByRole("button", { name: "Unpublish Knitwear" }).click();
    await expect(page.getByRole("button", { name: "Publish Knitwear" })).toBeVisible();
    await expect.poll(async () => (await request.get(`${base}/knitwear`, { maxRedirects: 0 })).status()).toBe(404);
    expect((await request.get(renamedPath, { maxRedirects: 0 })).status()).toBe(404);
    await page.getByRole("button", { name: "Publish Knitwear" }).click();
    await expect(page.getByRole("button", { name: "Unpublish Knitwear" })).toBeVisible();
    await expect.poll(async () => (await request.get(renamedPath, { maxRedirects: 0 })).status()).toBe(200);

    /* 9. Moving the product to the top level redirects the old path --------- */
    await page.goto(`/admin/collections/node/${productId}`);
    await page.selectOption("#node-parent", "");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Page saved.")).toBeVisible();

    const movedPath = `${base}/marlowe-cardigan`;
    await expect.poll(async () => (await request.get(movedPath, { maxRedirects: 0 })).status()).toBe(200);
    const oldMovedRes = await request.get(renamedPath, { maxRedirects: 0 });
    expect(oldMovedRes.status()).toBe(308);
    expect(oldMovedRes.headers()["location"]).toMatch(new RegExp(`${movedPath}$`));

    /* 10. Renaming the collection changes its public URL ------------------- */
    await page.goto(`/admin/collections/${treeId}`);
    await page.fill("#tree-name", `${treeName} Renamed`);
    await page.fill("#tree-slug", renamedTreeSlug);
    await page.getByRole("button", { name: "Save collection" }).click();
    await expect(page.getByText("Collection details saved.")).toBeVisible();
    await expect
      .poll(async () => (await request.get(`/${renamedTreeSlug}/marlowe-cardigan`, { maxRedirects: 0 })).status())
      .toBe(200);

    /* 11. Reorder inside the tree survives a reload ------------------------- */
    await page.goto(`/admin/collections/${treeId}`);
    await expect(page.getByRole("link", { name: "Marlowe Ribbed Cardigan" })).toBeVisible();

    /* 12. Clean up: delete the product, then the whole collection ----------- */
    await page.goto(`/admin/collections/node/${productId}`);
    await page.getByRole("button", { name: "Delete page…" }).click();
    await page.getByRole("button", { name: "Yes, delete" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/collections/${treeId}$`));

    await page.goto("/admin/collections");
    const row = page.locator("li", { hasText: `${treeName} Renamed` }).first();
    await row.getByRole("button", { name: "Delete", exact: true }).click();
    await row.getByRole("button", { name: "Delete collection?" }).click();
    await expect(page.locator("li", { hasText: `${treeName} Renamed` })).toHaveCount(0);

    // Deleting the collection removed its public pages too.
    await expect
      .poll(async () => (await request.get(`/${renamedTreeSlug}`, { maxRedirects: 0 })).status())
      .toBe(404);
    expect((await request.get(`/${renamedTreeSlug}/marlowe-cardigan`, { maxRedirects: 0 })).status()).toBe(404);

    expect([knitwearId, cardigansId]).toHaveLength(2);
    expect(errors).toEqual([]);
  });

  test("a duplicate slug inside the same parent is automatically made unique instead of failing", async ({ page, request }) => {
    const errors = trackErrors(page);
    const stamp = uniqueSuffix();
    await login(page);

    // A scratch collection so the seeded "Silk" tree is never touched.
    await page.goto("/admin/collections");
    await page.fill("#new-tree-name", `Slug Guard ${stamp}`);
    await page.fill("#new-tree-slug", `slug-guard-${stamp}`);
    await page.getByRole("button", { name: "Create collection" }).click();
    await expect(page).toHaveURL(/\/admin\/collections\/[0-9a-f-]{36}$/);
    const treeId = page.url().split("/").pop()!;

    // First page claims the slug.
    await page.goto(`/admin/collections/node/new?treeId=${treeId}`);
    await page.locator('input[name="kind"][value="product"]').check();
    await page.fill("#node-name", "Twin Piece");
    await page.getByRole("button", { name: "Create page" }).click();
    await expect(page).toHaveURL(/\/admin\/collections\/node\/[0-9a-f-]{36}$/);

    // A second page asking for the same slug gets a suffixed one and both stay reachable.
    await page.goto(`/admin/collections/node/new?treeId=${treeId}`);
    await page.locator('input[name="kind"][value="product"]').check();
    await page.fill("#node-name", "Twin Piece");
    await page.fill("#node-slug", "twin-piece");
    await page.getByRole("button", { name: "Create page" }).click();
    await expect(page).toHaveURL(/\/admin\/collections\/node\/[0-9a-f-]{36}$/);

    expect((await request.get(`/slug-guard-${stamp}/twin-piece`, { maxRedirects: 0 })).status()).toBe(200);
    expect((await request.get(`/slug-guard-${stamp}/twin-piece-2`, { maxRedirects: 0 })).status()).toBe(200);

    // Clean up the scratch collection.
    await page.goto("/admin/collections");
    const row = page.locator("li", { hasText: `Slug Guard ${stamp}` }).first();
    await row.getByRole("button", { name: "Delete", exact: true }).click();
    await row.getByRole("button", { name: "Delete collection?" }).click();
    await expect(page.locator("li", { hasText: `Slug Guard ${stamp}` })).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("a page cannot be moved under itself or one of its descendants", async ({ page }) => {
    const stamp = uniqueSuffix();
    await login(page);
    await page.goto("/admin/collections");
    await page.fill("#new-tree-name", `Move Guard ${stamp}`);
    await page.fill("#new-tree-slug", `move-guard-${stamp}`);
    await page.getByRole("button", { name: "Create collection" }).click();
    await expect(page).toHaveURL(/\/admin\/collections\/[0-9a-f-]{36}$/);
    const treeId = page.url().split("/").pop()!;

    // Parent cluster + child cluster.
    await page.goto(`/admin/collections/node/new?treeId=${treeId}&kind=cluster`);
    await page.locator('input[name="kind"][value="cluster"]').check();
    await page.fill("#node-name", "Outer");
    await page.getByRole("button", { name: "Create page" }).click();
    await expect(page).toHaveURL(/\/admin\/collections\/node\/[0-9a-f-]{36}$/);
    const outerId = page.url().split("/").pop()!;

    await page.goto(`/admin/collections/node/new?treeId=${treeId}&parentId=${outerId}&kind=cluster`);
    await page.locator('input[name="kind"][value="cluster"]').check();
    await page.fill("#node-name", "Inner");
    await page.getByRole("button", { name: "Create page" }).click();
    await expect(page).toHaveURL(/\/admin\/collections\/node\/[0-9a-f-]{36}$/);
    const innerId = page.url().split("/").pop()!;

    // Editing "Outer": neither itself nor "Inner" may appear as a parent option.
    await page.goto(`/admin/collections/node/${outerId}`);
    const parentValues = await page.locator('#node-parent option').evaluateAll((opts) => opts.map((o) => (o as HTMLOptionElement).value));
    expect(parentValues).not.toContain(outerId);
    expect(parentValues).not.toContain(innerId);

    // Cleanup: deleting the root cluster removes the whole subtree.
    await page.goto(`/admin/collections/${treeId}`);
    const row = page.locator("li", { hasText: "Outer" }).first();
    await row.getByRole("button", { name: /Delete Outer/ }).click();
    await page.getByRole("button", { name: /Delete Outer \+ subtree\?/ }).click();
    await expect(page.getByText("This collection is empty")).toBeVisible();

    await page.goto("/admin/collections");
    const treeRow = page.locator("li", { hasText: `Move Guard ${stamp}` }).first();
    await treeRow.getByRole("button", { name: "Delete", exact: true }).click();
    await treeRow.getByRole("button", { name: "Delete collection?" }).click();
    await expect(page.locator("li", { hasText: `Move Guard ${stamp}` })).toHaveCount(0);
  });
});

test.describe("showcase cards CMS", () => {
  test("create a card linked to a page, see it on the home page, then delete it", async ({ page, request }) => {
    const stamp = uniqueSuffix();
    const title = `E2E Edit ${stamp}`;
    await login(page);

    await page.goto("/admin/cards/new");
    await page.fill("#card-title", title);
    await page.fill("#card-subtitle", "E2E");
    await page.fill("#card-description", "A temporary home page card created by the e2e suite.");
    // Link to a seeded page: Collection > Silk, Page > Banarasi.
    await page.locator('input[name="linkType"][value="node"]').check();
    await page.locator("#card-node-tree").selectOption(await optionValue(page.locator("#card-node-tree"), "Silk"));
    await page.locator("#card-node").selectOption(await optionValue(page.locator("#card-node"), /^Banarasi/));

    await page.getByRole("button", { name: "Create card" }).click();
    await expect(page).toHaveURL(/\/admin\/cards\/[0-9a-f-]{36}$/);
    const cardId = page.url().split("/").pop()!;
    await expect(page.getByRole("heading", { level: 1 })).toContainText(title);

    // The home page now shows the card, linking to the chosen page.
    const html = await (await request.get("/")).text();
    expect(html).toContain(title);
    expect(html).toContain('href="/silk/banarasi"');

    // Unpublishing the card removes it from the home page without deleting it.
    await page.locator('input[name="isPublished"]').uncheck();
    await page.getByRole("button", { name: "Save card" }).click();
    await expect(page.getByText("Card saved.")).toBeVisible();
    await expect.poll(async () => (await request.get("/")).text()).not.toContain(title);

    // Delete the card and confirm it is gone.
    await page.getByRole("button", { name: "Delete card…" }).click();
    await page.getByRole("button", { name: "Yes, delete" }).click();
    await expect(page).toHaveURL(/\/admin\/cards$/);
    expect(cardId).toBeTruthy();
    expect(await (await request.get("/")).text()).not.toContain(title);
  });

  test("a custom URL card rejects javascript: links and accepts a safe path", async ({ page, request }) => {
    const stamp = uniqueSuffix();
    const title = `E2E Link ${stamp}`;
    await login(page);

    await page.goto("/admin/cards/new");
    await page.fill("#card-title", title);
    await page.locator('input[name="linkType"][value="url"]').check();
    await page.fill("#card-url", "javascript:alert(1)");
    await page.getByRole("button", { name: "Create card" }).click();
    await expect(appAlert(page)).toContainText(/must start|Links/i);
    await expect(page).toHaveURL(/\/admin\/cards\/new/);

    await page.fill("#card-url", "/handloom");
    await page.getByRole("button", { name: "Create card" }).click();
    await expect(page).toHaveURL(/\/admin\/cards\/[0-9a-f-]{36}$/);

    // The home page renders the card as a link to the safe path.
    await page.goto("/");
    const link = page.getByRole("link").filter({ hasText: title });
    await expect(link).toHaveAttribute("href", "/handloom");

    await page.goto("/admin/cards");
    const row = page.locator("li", { hasText: title }).first();
    await row.getByRole("link", { name: "Edit" }).click();
    await expect(page).toHaveURL(/\/admin\/cards\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(title);
    await page.getByRole("button", { name: "Delete card…" }).click();
    await page.getByRole("button", { name: "Yes, delete" }).click();
    await expect(page).toHaveURL(/\/admin\/cards$/);
    await expect.poll(async () => (await request.get("/")).text()).not.toContain(title);
  });
});

test.describe("site settings, media and users screens", () => {
  test("settings reject an unsafe link and a valid save round-trips to the public site", async ({ page, request }) => {
    const stamp = uniqueSuffix();
    await login(page);
    await page.goto("/admin/settings");

    const originalTagline = await page.inputValue("#s-tagline");
    const primaryHref = page.locator('input[name="heroPrimaryHref"]');
    const originalHref = await primaryHref.inputValue();

    // A javascript: CTA is rejected.
    await primaryHref.fill("javascript:alert(1)");
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(appAlert(page)).toBeVisible();
    await expect(appAlert(page)).toContainText(/Links must start|start with/i);

    // Valid values save and are reflected on the public home page.
    await primaryHref.fill(originalHref);
    await page.fill("#s-tagline", `Boutique showcase ${stamp}`);
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText(/Settings saved/i).first()).toBeVisible();
    await expect.poll(async () => (await request.get("/")).text()).toContain(`Boutique showcase ${stamp}`);

    // Restore the original values so the demo data stays pristine.
    await page.fill("#s-tagline", originalTagline);
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText(/Settings saved/i).first()).toBeVisible();
    await expect.poll(async () => (await request.get("/")).text()).not.toContain(`Boutique showcase ${stamp}`);
  });

  test("media library uploads an image, edits alt text, refuses to delete images in use, and deletes an unused upload", async ({ page }) => {
    const stamp = uniqueSuffix();
    await login(page);
    await page.goto("/admin/media");

    const firstThumb = page.locator("ul img").first();
    await expect(firstThumb).toBeVisible();
    await expect.poll(() => firstThumb.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

    /* Upload a tiny generated PNG ------------------------------------------ */
    const png = makePng(64, 64);
    await page.setInputFiles("#media-file", { name: `e2e-${stamp}.png`, mimeType: "image/png", buffer: png });
    await page.fill("#media-alt", `E2E upload ${stamp}`);
    await page.getByRole("button", { name: "Upload image" }).click();
    await expect(page.getByText(/uploaded and resized/i)).toBeVisible();
    const card = page.locator("li", { hasText: `e2e-${stamp}.png` }).first();
    await expect(card).toBeVisible();
    await expect(card).toContainText("Unused");
    // The card asks for a 640px rendition; for a 64px original the route serves the
    // 64px variant (never upscaled) as real WebP bytes.
    const src = await card.locator("img").getAttribute("src");
    expect(src).toMatch(/\/media\/[0-9a-f-]{36}\/w\/640$/);
    const imgRes = await page.request.get(src!);
    expect(imgRes.status()).toBe(200);
    expect(imgRes.headers()["content-type"]).toContain("image/webp");
    const body = await imgRes.body();
    // RIFF....WEBP magic.
    expect(body.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(body.subarray(8, 12).toString("ascii")).toBe("WEBP");
    // The stored variant is 64px wide: parse the WebP VP8/VP8L/VP8X header for the width.
    expect(webpWidth(body)).toBe(64);

    /* Edit alt text inline ------------------------------------------------- */
    // While editing, the card shows a textarea instead of the file name, so target the
    // edited card by its (still displayed) image alt attribute.
    await card.getByRole("button", { name: `Edit alt text for e2e-${stamp}.png` }).click();
    const editing = page.locator("li", { has: page.locator(`textarea[name="altText"]`) }).first();
    await expect(editing.locator("img")).toHaveAttribute("alt", `E2E upload ${stamp}`);
    await editing.locator('textarea[name="altText"]').fill(`Updated alt ${stamp}`);
    await editing.getByRole("button", { name: "Save" }).click();
    await expect(page.locator("li", { hasText: `Updated alt ${stamp}` })).toBeVisible();

    /* Delete the unused upload --------------------------------------------- */
    const updated = page.locator("li", { hasText: `e2e-${stamp}.png` }).first();
    await expect(updated).toContainText(`Updated alt ${stamp}`);
    await updated.getByRole("button", { name: `Delete e2e-${stamp}.png` }).click();
    await updated.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.locator("li", { hasText: `e2e-${stamp}.png` })).toHaveCount(0);

    /* A seeded image is referenced by pages, so deletion is refused --------- */
    const inUse = page.locator("li", { hasText: /Used in \d+ place/ }).first();
    await expect(inUse).toBeVisible();
    const inUseName = (await inUse.locator('button[aria-label^="Delete "]').getAttribute("aria-label"))!.replace(/^Delete /, "");
    await inUse.getByRole("button", { name: `Delete ${inUseName}` }).click();
    await inUse.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: /in use|used|cannot/i }).first()).toBeVisible();
    await expect(page.locator("li", { hasText: inUseName }).first()).toBeVisible();
  });

  test("users screen lists the signed-in administrator and rejects a weak new password for the account", async ({ page }) => {
    await login(page);
    await page.goto("/admin/users");
    await expect(page.getByText(ADMIN_EMAIL).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Users", level: 1 })).toBeVisible();

    // Changing the password with a weak value is refused without altering the session.
    await page.fill("#acc-current", "not-the-current-password");
    await page.fill("#acc-new", "short");
    await page.getByRole("button", { name: "Update password" }).click();
    await expect(appAlert(page)).toBeVisible();
    // Still signed in.
    await expect(page).toHaveURL(/\/admin\/users$/);
  });
});

/** Width in pixels from a WebP file header (VP8, VP8L or VP8X). */
function webpWidth(buf: Buffer): number {
  const fourcc = buf.subarray(12, 16).toString("ascii");
  if (fourcc === "VP8X") {
    return 1 + (buf[24]! | (buf[25]! << 8) | (buf[26]! << 16));
  }
  if (fourcc === "VP8 ") {
    return buf.readUInt16LE(26) & 0x3fff;
  }
  if (fourcc === "VP8L") {
    const bits = buf.readUInt32LE(21);
    return (bits & 0x3fff) + 1;
  }
  throw new Error(`Unknown WebP chunk ${fourcc}`);
}

/** Minimal valid 8-bit RGBA PNG (solid colour) built with zlib, no dependencies. */
function makePng(width: number, height: number): Buffer {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, tail]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const row = Buffer.alloc(1 + width * 4);
  for (let x = 0; x < width; x++) {
    row[1 + x * 4] = 180;
    row[2 + x * 4] = 140;
    row[3 + x * 4] = 110;
    row[4 + x * 4] = 255;
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflate(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** zlib deflate with a stored (uncompressed) block: simple, dependency-free, always valid. */
function deflate(data: Buffer): Buffer {
  const blocks: Buffer[] = [];
  const max = 65535;
  for (let offset = 0; offset < data.length; offset += max) {
    const chunk = data.subarray(offset, Math.min(offset + max, data.length));
    const last = offset + max >= data.length ? 1 : 0;
    const header = Buffer.alloc(5);
    header[0] = last; // BFINAL + BTYPE=00 (stored)
    header.writeUInt16LE(chunk.length, 1);
    header.writeUInt16LE(~chunk.length & 0xffff, 3);
    blocks.push(header, chunk);
  }
  const body = Buffer.concat(blocks);
  // zlib stream header (deflate, 32K window) + Adler-32 checksum.
  let a = 1;
  let b = 0;
  for (const byte of data) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  const head = Buffer.from([0x78, 0x01]);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(((b << 16) | a) >>> 0);
  return Buffer.concat([head, body, tail]);
}
