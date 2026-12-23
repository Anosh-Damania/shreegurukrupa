import { asc, eq } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { showcaseCards, siteSettings, type ShowcaseCard, type SiteSettings } from "@/lib/db/schema";

export async function listShowcaseCards(db: Database): Promise<ShowcaseCard[]> {
  return db.select().from(showcaseCards).orderBy(asc(showcaseCards.position), asc(showcaseCards.createdAt));
}

export async function listPublishedShowcaseCards(db: Database): Promise<ShowcaseCard[]> {
  const rows = await listShowcaseCards(db);
  return rows.filter((c) => c.isPublished);
}

export async function getShowcaseCardById(db: Database, id: string): Promise<ShowcaseCard | null> {
  const rows = await db.select().from(showcaseCards).where(eq(showcaseCards.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getSettings(db: Database): Promise<SiteSettings | null> {
  const rows = await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  return rows[0] ?? null;
}
