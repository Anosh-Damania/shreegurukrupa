/**
 * Minimal, dependency-free text helpers shared by domain, services and UI.
 * Kept pure so they can be unit tested in a plain Node environment.
 */

/** Convert plain text into paragraphs; single newlines inside a paragraph become <br> semantics. */
export function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Turn an arbitrary specification key into a stable id fragment. */
export function toKeyId(key: string): string {
  const cleaned = key
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "spec";
}

/**
 * Normalise a free-form specification map:
 *  - trims keys and values
 *  - drops entries with an empty key
 *  - removes exact duplicate keys (first wins, since author order matters)
 */
export function normalizeSpecifications(input: Record<string, string> | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input) return out;
  for (const [rawKey, rawValue] of Object.entries(input)) {
    const key = String(rawKey).trim();
    if (!key || key.length > 80) continue;
    if (Object.prototype.hasOwnProperty.call(out, key)) continue;
    out[key] = String(rawValue ?? "").trim().slice(0, 500);
  }
  return out;
}

/**
 * Parse the CMS textarea format for specifications: one `Key: Value` per line.
 * A line without a colon is treated as a key with an empty value.
 */
export function parseSpecificationsText(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const idx = trimmed.indexOf(":");
    const key = (idx === -1 ? trimmed : trimmed.slice(0, idx)).trim();
    const value = idx === -1 ? "" : trimmed.slice(idx + 1).trim();
    if (!key) continue;
    if (Object.prototype.hasOwnProperty.call(out, key)) continue;
    out[key] = value;
  }
  return normalizeSpecifications(out);
}

/** Serialise a specification map back to the editable textarea format. */
export function formatSpecificationsText(specs: Record<string, string>): string {
  return Object.entries(specs)
    .map(([key, value]) => (value ? `${key}: ${value}` : key))
    .join("\n");
}

/** Truncate at a word boundary for meta descriptions and cards. */
export function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  if (max <= 1) return "…";
  const cut = clean.slice(0, max - 1);
  // If the character right after the cut is a space, the cut already ends on a whole word.
  if (clean.charAt(max - 1) === " ") return `${cut.trimEnd()}…`;
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}
