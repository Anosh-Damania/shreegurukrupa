import { describe, expect, it } from "vitest";
import {
  LISTING_PAGE_SIZE,
  MAX_LISTING_OFFSET,
  MAX_LISTING_PAGE_SIZE,
  MIN_LISTING_PAGE_SIZE,
  clampInt,
  paginateListing,
} from "@/lib/domain/listing";

const items = Array.from({ length: 10 }, (_, i) => ({ id: `item-${i}` }));

describe("clampInt", () => {
  it("clamps values into range and truncates decimals", () => {
    expect(clampInt(5, 1, 10, 3)).toBe(5);
    expect(clampInt("7", 1, 10, 3)).toBe(7);
    expect(clampInt(2.9, 1, 10, 3)).toBe(2);
    expect(clampInt(0, 1, 10, 3)).toBe(1);
    expect(clampInt(99, 1, 10, 3)).toBe(10);
    expect(clampInt(-5, 0, 10, 3)).toBe(0);
  });

  it("falls back for missing, empty or non-numeric input", () => {
    expect(clampInt(undefined, 1, 10, 3)).toBe(3);
    expect(clampInt(null, 1, 10, 3)).toBe(3);
    expect(clampInt("", 1, 10, 3)).toBe(3);
    expect(clampInt("abc", 1, 10, 3)).toBe(3);
    expect(clampInt("7px", 1, 10, 3)).toBe(7);
    expect(clampInt(NaN, 1, 10, 3)).toBe(3);
    expect(clampInt(Infinity, 1, 10, 3)).toBe(3);
  });
});

describe("paginateListing", () => {
  it("returns the first page with an offset to continue from", () => {
    const page = paginateListing(items, 0, 4);
    expect(page.items.map((i) => i.id)).toEqual(["item-0", "item-1", "item-2", "item-3"]);
    expect(page.total).toBe(10);
    expect(page.nextOffset).toBe(4);
  });

  it("walks to the end and reports no next page on the last (partial) slice", () => {
    const second = paginateListing(items, 4, 4);
    expect(second.items.map((i) => i.id)).toEqual(["item-4", "item-5", "item-6", "item-7"]);
    expect(second.nextOffset).toBe(8);

    const last = paginateListing(items, 8, 4);
    expect(last.items.map((i) => i.id)).toEqual(["item-8", "item-9"]);
    expect(last.nextOffset).toBeNull();
  });

  it("returns an empty page past the end without a next offset", () => {
    const page = paginateListing(items, 50, 4);
    expect(page.items).toEqual([]);
    expect(page.total).toBe(10);
    expect(page.nextOffset).toBeNull();
  });

  it("handles an empty listing", () => {
    const page = paginateListing([], 0, 6);
    expect(page.items).toEqual([]);
    expect(page.nextOffset).toBeNull();
  });

  it("treats negative offsets as zero", () => {
    expect(paginateListing(items, -4, 3).items.map((i) => i.id)).toEqual(["item-0", "item-1", "item-2"]);
  });

  it("clamps untrusted limits and offsets to the safe bounds", () => {
    expect(paginateListing(items, 0, 0).items).toHaveLength(MIN_LISTING_PAGE_SIZE);
    expect(paginateListing(items, 0, 10_000).items).toHaveLength(Math.min(MAX_LISTING_PAGE_SIZE, items.length));
    expect(paginateListing(items, 1e12, 4).nextOffset).toBeNull();
    expect(MAX_LISTING_OFFSET).toBeGreaterThanOrEqual(items.length);
    expect(LISTING_PAGE_SIZE).toBeGreaterThanOrEqual(MIN_LISTING_PAGE_SIZE);
    expect(LISTING_PAGE_SIZE).toBeLessThanOrEqual(MAX_LISTING_PAGE_SIZE);
  });
});
