import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { media, mediaVariants, type Media, type MediaVariant } from "@/lib/db/schema";

export async function listMedia(db: Database, limit = 200, offset = 0): Promise<Media[]> {
  return db.select().from(media).orderBy(desc(media.createdAt)).limit(limit).offset(offset);
}

export async function countMedia(db: Database): Promise<number> {
  const rows = await db.select({ id: media.id }).from(media);
  return rows.length;
}

export async function getMediaById(db: Database, id: string): Promise<Media | null> {
  const rows = await db.select().from(media).where(eq(media.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getMediaByIds(db: Database, ids: string[]): Promise<Media[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return [];
  return db.select().from(media).where(inArray(media.id, unique));
}

export async function getVariant(db: Database, mediaId: string, width: number, format: string): Promise<MediaVariant | null> {
  const rows = await db
    .select()
    .from(mediaVariants)
    .where(and(eq(mediaVariants.mediaId, mediaId), eq(mediaVariants.width, width), eq(mediaVariants.format, format)))
    .limit(1);
  return rows[0] ?? null;
}

export async function listVariantWidths(db: Database, mediaId: string): Promise<number[]> {
  const rows = await db
    .select({ width: mediaVariants.width })
    .from(mediaVariants)
    .where(eq(mediaVariants.mediaId, mediaId))
    .orderBy(asc(mediaVariants.width));
  return [...new Set(rows.map((r) => r.width))];
}
