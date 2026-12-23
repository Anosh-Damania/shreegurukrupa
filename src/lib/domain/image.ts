/**
 * Pure image-variant rules shared by the server (processing + serving) and the browser
 * (building `srcset`). No Node or DOM APIs here so both sides can import it.
 */

/** Rendered widths stored for every uploaded image. */
export const VARIANT_WIDTHS = [320, 640, 960, 1280, 1920] as const;
/** Extra small rendition used for thumbnails and admin previews. */
export const AVATAR_WIDTH = 96;
/** Largest image side accepted at upload. */
export const MAX_INPUT_DIMENSION = 12000;
/** Smallest image side accepted at upload. */
export const MIN_INPUT_DIMENSION = 16;
/** Largest file size accepted at upload. */
export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

/**
 * The exact set of widths stored for an image of `displayWidth` pixels. Images are never
 * upscaled: a 700px-wide upload only gets 96, 320, 640 and 700.
 */
export function variantWidthsFor(displayWidth: number): number[] {
  const widths = new Set<number>();
  for (const w of VARIANT_WIDTHS) widths.add(Math.min(w, displayWidth));
  if (displayWidth > AVATAR_WIDTH) widths.add(AVATAR_WIDTH);
  return [...widths].sort((a, b) => a - b);
}

/** Pick the best stored width for a requested one: the smallest stored >= requested, else the largest. */
export function pickVariantWidth(available: number[], requested: number): number | null {
  const sorted = [...available].sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  return sorted.find((w) => w >= requested) ?? sorted[sorted.length - 1]!;
}

/** Rough width a `sizes` hint resolves to on a typical viewport, for the `src` fallback. */
export function fallbackWidthFor(sizes: string | undefined, storedWidths: number[]): number {
  if (storedWidths.length === 0) return 0;
  const sorted = [...storedWidths].sort((a, b) => a - b);
  const max = sorted[sorted.length - 1]!;
  if (!sizes) return max;
  // Ignore media-condition lengths such as "(min-width: 1024px)" so they are not mistaken
  // for the chosen slot width; only the length after each condition describes the slot.
  const hint = sizes.replace(/\([^)]*\)/g, " ");
  const px = /(\d+)px/.exec(hint);
  if (px) {
    const wanted = Number(px[1]);
    return sorted.find((w) => w >= wanted) ?? max;
  }
  const vw = /(\d+)vw/.exec(hint);
  if (vw) {
    const wanted = (Number(vw[1]) / 100) * 1440;
    return sorted.find((w) => w >= wanted) ?? max;
  }
  return max;
}
