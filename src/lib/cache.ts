/**
 * Central cache tags and invalidation helpers for the public site.
 *
 * The public pages are cached (`unstable_cache` + ISR) so a tiny, cheap host can serve a
 * lot of visits without touching Postgres. Any CMS mutation calls `revalidatePublic()`
 * so edits are visible immediately, without waiting for the ISR window.
 */
import { revalidatePath, revalidateTag } from "next/cache";

export const CACHE_TAGS = {
  settings: "public:settings",
  cards: "public:cards",
  trees: "public:trees",
  catalog: "public:catalog",
} as const;

/** ISR safety net in seconds: content refreshes at least once an hour even if a tag is missed. */
export const PUBLIC_REVALIDATE_SECONDS = 3600;

/**
 * Invalidate every public cache entry. Safe to call outside a Next request (CLI scripts,
 * seed, tests): Next throws when there is no incremental cache context, and there is
 * nothing to invalidate in that case anyway.
 */
export function revalidatePublic(): void {
  try {
    revalidatePath("/", "layout");
    for (const tag of Object.values(CACHE_TAGS)) revalidateTag(tag, "max");
  } catch {
    // Not running inside a Next request context: no cache to clear.
  }
}
