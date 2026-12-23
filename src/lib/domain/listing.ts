/**
 * Pure pagination rules for catalogue listings (tree and cluster pages). Shared by the
 * server (first render + API route) and covered by unit tests; no Node or DOM APIs here.
 */

/** Cards rendered on the first page of a listing, and fetched per subsequent page. */
export const LISTING_PAGE_SIZE = 6;

/** Smallest and largest page size accepted from a query string. */
export const MIN_LISTING_PAGE_SIZE = 1;
export const MAX_LISTING_PAGE_SIZE = 24;

/** Largest offset accepted from a query string (guards against absurd integers). */
export const MAX_LISTING_OFFSET = 100_000;

export interface ListingPage<T> {
  items: T[];
  /** Total number of items in the listing across all pages. */
  total: number;
  /** Offset to request next, or null when every item has been returned. */
  nextOffset: number | null;
}

/** Clamp an untrusted numeric value into `[min, max]`, falling back to `fallback` when not finite. */
export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

/**
 * Return one page of `items`. Offsets below zero are treated as zero; an offset at or past
 * the end returns an empty page with `nextOffset: null`.
 */
export function paginateListing<T>(items: readonly T[], offset: number, limit: number): ListingPage<T> {
  const total = items.length;
  const safeLimit = clampInt(limit, MIN_LISTING_PAGE_SIZE, MAX_LISTING_PAGE_SIZE, LISTING_PAGE_SIZE);
  const safeOffset = clampInt(offset, 0, MAX_LISTING_OFFSET, 0);
  const slice = items.slice(safeOffset, safeOffset + safeLimit);
  const next = safeOffset + slice.length;
  return {
    items: slice,
    total,
    nextOffset: next < total ? next : null,
  };
}
