import sharp, { type Metadata } from "sharp";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  media,
  mediaVariants,
  nodeMedia,
  siteSettings,
  showcaseCards,
  type Media,
} from "@/lib/db/schema";
import { NotFoundError, PayloadTooLargeError, UnsupportedMediaError } from "@/lib/domain/errors";
import { revalidatePublic } from "@/lib/cache";

import {
  AVATAR_WIDTH,
  MAX_INPUT_DIMENSION,
  MAX_UPLOAD_BYTES,
  MIN_INPUT_DIMENSION,
  VARIANT_WIDTHS,
  pickVariantWidth,
  variantWidthsFor,
} from "@/lib/domain/image";

export { AVATAR_WIDTH, MAX_UPLOAD_BYTES, VARIANT_WIDTHS, pickVariantWidth, variantWidthsFor };

export const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
  "image/tiff",
]);

/** Formats accepted as uploads; sharp must recognise the real bytes, not just the header. */
const ALLOWED_SHARP_FORMATS = new Set(["jpeg", "png", "webp", "avif", "heif", "gif", "tiff"]);

export interface UploadedMedia {
  id: string;
  filename: string;
  width: number;
  height: number;
  sizeBytes: number;
  altText: string;
}

function mapMedia(row: Media): UploadedMedia {
  return {
    id: row.id,
    filename: row.filename,
    width: row.width,
    height: row.height,
    sizeBytes: row.sizeBytes,
    altText: row.altText,
  };
}

/**
 * Validate and process an uploaded image, then persist the original metadata and every
 * resized variant in one transaction. The bytes come from the browser and must never be
 * trusted: the real format is detected by decoding, not from the filename or mime type.
 */
export async function uploadMedia(input: { bytes: Buffer; filename: string; mimeType: string; altText?: string }): Promise<UploadedMedia> {
  if (!input.bytes || input.bytes.length === 0) throw new UnsupportedMediaError("The file is empty");
  if (input.bytes.length > MAX_UPLOAD_BYTES) {
    throw new PayloadTooLargeError(`Images must be ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB or smaller`);
  }
  if (input.mimeType && !ALLOWED_MIME_TYPES.has(input.mimeType.toLowerCase())) {
    throw new UnsupportedMediaError("Only JPEG, PNG, WebP, AVIF, GIF and TIFF images are supported");
  }

  let meta: Metadata;
  try {
    meta = await sharp(input.bytes, { limitInputPixels: 80_000_000 }).metadata();
  } catch {
    throw new UnsupportedMediaError("The file could not be read as an image");
  }
  if (!meta.format || !ALLOWED_SHARP_FORMATS.has(meta.format) || !meta.width || !meta.height) {
    throw new UnsupportedMediaError("Only JPEG, PNG, WebP, AVIF, GIF and TIFF images are supported");
  }
  if (meta.width > MAX_INPUT_DIMENSION || meta.height > MAX_INPUT_DIMENSION) {
    throw new UnsupportedMediaError(`Images must be at most ${MAX_INPUT_DIMENSION}px on each side`);
  }
  if (meta.width < MIN_INPUT_DIMENSION || meta.height < MIN_INPUT_DIMENSION) {
    throw new UnsupportedMediaError(`Images must be at least ${MIN_INPUT_DIMENSION}px on each side`);
  }

  // EXIF orientation: rotate to the visual orientation before measuring, otherwise
  // portrait phone photos would be stored as landscape with a rotation flag.
  const oriented = input.bytes;
  const orientedMeta = await sharp(oriented, { limitInputPixels: 80_000_000 }).rotate().metadata();
  const displayWidth = orientedMeta.width ?? meta.width;
  const displayHeight = orientedMeta.height ?? meta.height;

  // WebP is generated for every variant width. It is universally supported and keeps
  // uploads fast and storage small; `format` stays in the schema for future formats.
  const sortedWidths = variantWidthsFor(displayWidth);
  const variants: { width: number; format: string; bytes: Buffer; sizeBytes: number }[] = [];
  for (const width of sortedWidths) {
    const webp = await sharp(oriented, { limitInputPixels: 80_000_000 })
      .rotate()
      .resize({ width, withoutEnlargement: true, fit: "inside" })
      .webp({ quality: 80, effort: 4 })
      .toBuffer();
    variants.push({ width, format: "webp", bytes: webp, sizeBytes: webp.length });
  }

  const filename = (input.filename || "image").replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 180);
  const altText = (input.altText ?? "").trim().slice(0, 300);

  const db = getDb();
  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(media)
      .values({
        filename,
        mimeType: "image/webp",
        width: displayWidth,
        height: displayHeight,
        sizeBytes: input.bytes.length,
        altText,
      })
      .returning();
    await tx.insert(mediaVariants).values(
      variants.map((v) => ({
        mediaId: row!.id,
        width: v.width,
        format: v.format,
        bytes: v.bytes,
        sizeBytes: v.sizeBytes,
      })),
    );
    return row!;
  });

  revalidatePublic();
  return mapMedia(created);
}

export async function updateMediaAlt(id: string, altText: string): Promise<void> {
  const db = getDb();
  const existing = await db.select({ id: media.id }).from(media).where(eq(media.id, id)).limit(1);
  if (!existing[0]) throw new NotFoundError("Image not found");
  await db
    .update(media)
    .set({ altText: altText.trim().slice(0, 300) })
    .where(eq(media.id, id));
  revalidatePublic();
}

/** Where a media item is used, so the CMS can warn before deleting it. */
export async function getMediaUsage(id: string): Promise<{ total: number; nodeCount: number; cardCount: number; settingsCount: number }> {
  const db = getDb();
  const [galleryUses, cardUses, heroUses, storyUses, coverRows] = await Promise.all([
    db.select({ id: nodeMedia.id }).from(nodeMedia).where(eq(nodeMedia.mediaId, id)),
    db.select({ id: showcaseCards.id }).from(showcaseCards).where(eq(showcaseCards.mediaId, id)),
    db.select({ id: siteSettings.id }).from(siteSettings).where(eq(siteSettings.heroMediaId, id)),
    db.select({ id: siteSettings.id }).from(siteSettings).where(eq(siteSettings.storyMediaId, id)),
    db.execute<{ count: number }>(sql`SELECT count(*)::int AS count FROM nodes WHERE cover_media_id = ${id}`),
  ]);
  const coverCount = Number(coverRows[0]?.count ?? 0);
  const nodeCount = galleryUses.length + coverCount;
  const settingsCount = heroUses.length + storyUses.length;
  return {
    nodeCount,
    cardCount: cardUses.length,
    settingsCount,
    total: nodeCount + cardUses.length + settingsCount,
  };
}

/**
 * Delete an image and its variants. Callers must check `getMediaUsage` first; FK
 * constraints would otherwise block or null the references. Variants cascade.
 */
export async function deleteMedia(id: string): Promise<void> {
  const db = getDb();
  const usage = await getMediaUsage(id);
  if (usage.total > 0) {
    throw new MediaInUseError(usage);
  }
  const existing = await db.select({ id: media.id }).from(media).where(eq(media.id, id)).limit(1);
  if (!existing[0]) throw new NotFoundError("Image not found");
  await db.delete(media).where(eq(media.id, id));
  revalidatePublic();
}

export class MediaInUseError extends Error {
  readonly usage: Awaited<ReturnType<typeof getMediaUsage>>;
  constructor(usage: Awaited<ReturnType<typeof getMediaUsage>>) {
    super("This image is still in use. Remove it from the places listed before deleting it.");
    this.name = "MediaInUseError";
    this.usage = usage;
  }
}
