/** Normalise arbitrary text to a URL safe slug. Unicode letters are preserved. */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

/**
 * Top-level paths owned by the application itself. A collection slug or top-level node
 * slug that collides with one of these would be unreachable (or shadow `robots.txt` and
 * friends), so `ensureSlug` renames them. Note: `contact` and `about` are NOT reserved —
 * collections like `/about` or pages like `/silk/about` are perfectly valid content.
 */
export const RESERVED_TOP_LEVEL_SLUGS = new Set([
  "admin",
  "api",
  "media",
  "assets",
  "_next",
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
  "manifest.webmanifest",
  "search",
]);

export function isReservedSlug(slug: string): boolean {
  return RESERVED_TOP_LEVEL_SLUGS.has(slug.toLowerCase());
}

/**
 * Turn user input into a non-empty, non-reserved slug. Falls back to `fallback` when the
 * input slugifies to nothing (e.g. only punctuation).
 */
export function ensureSlug(input: string, fallback = "item"): string {
  let slug = slugify(input);
  if (!slug) slug = fallback;
  if (isReservedSlug(slug)) slug = `${slug}-item`;
  return slug;
}
