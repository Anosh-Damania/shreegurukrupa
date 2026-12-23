import { describe, expect, it } from "vitest";
import { ensureSlug, isReservedSlug, slugify } from "@/lib/domain/slug";

describe("slugify", () => {
  it("lowercases and hyphenates words", () => {
    expect(slugify("Silk Slip Dress")).toBe("silk-slip-dress");
  });

  it("strips diacritics", () => {
    expect(slugify("Café Crème")).toBe("cafe-creme");
  });

  it("turns ampersands into 'and'", () => {
    expect(slugify("Dresses & Skirts")).toBe("dresses-and-skirts");
  });

  it("handles apostrophes and accents consistently", () => {
    expect(slugify("Women's L’Atelier")).toBe("womens-latelier");
  });

  it("collapses runs of punctuation and trims leading/trailing hyphens", () => {
    expect(slugify("  --Hello,   World!!-- ")).toBe("hello-world");
  });

  it("returns an empty string for input with no usable characters", () => {
    expect(slugify("💃✨")).toBe("");
  });

  it("caps length at 80 characters without leaving a trailing hyphen", () => {
    const long = "a".repeat(79) + " b";
    const result = slugify(long);
    expect(result.length).toBeLessThanOrEqual(80);
    expect(result.endsWith("-")).toBe(false);
  });
});

describe("ensureSlug", () => {
  it("falls back to the provided fallback when input is unusable", () => {
    expect(ensureSlug("!!!", "item")).toBe("item");
  });

  it("renames reserved top-level words", () => {
    expect(ensureSlug("admin", "item")).toBe("admin-item");
    expect(ensureSlug("search")).toBe("search-item");
    expect(ensureSlug("media")).toBe("media-item");
  });

  it("does not reserve ordinary content words like 'contact' or 'about'", () => {
    expect(isReservedSlug("contact")).toBe(false);
    expect(isReservedSlug("about")).toBe(false);
    expect(ensureSlug("Contact")).toBe("contact");
    expect(ensureSlug("About")).toBe("about");
  });

  it("is case-insensitive for reserved words", () => {
    expect(isReservedSlug("ADMIN")).toBe(true);
    expect(ensureSlug("Sitemap.xml")).toBe("sitemap-xml");
  });
});
