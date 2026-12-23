import { eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { media, nodes, showcaseCards, trees } from "@/lib/db/schema";
import { NotFoundError, ValidationError } from "@/lib/domain/errors";
import type { ShowcaseCardInput } from "@/lib/validation/schemas";
import { revalidatePublic } from "@/lib/cache";

async function validateCardReferences(input: ShowcaseCardInput): Promise<{
  mediaId: string | null;
  linkTreeId: string | null;
  linkNodeId: string | null;
  linkUrl: string;
}> {
  const db = getDb();
  const mediaId = input.mediaId ?? null;
  if (mediaId) {
    const found = await db.select({ id: media.id }).from(media).where(eq(media.id, mediaId)).limit(1);
    if (!found[0]) throw new ValidationError("The selected image no longer exists");
  }

  let linkTreeId: string | null = null;
  let linkNodeId: string | null = null;
  let linkUrl = "";
  if (input.linkType === "tree") {
    linkTreeId = input.linkTreeId ?? null;
    const found = linkTreeId ? await db.select({ id: trees.id }).from(trees).where(eq(trees.id, linkTreeId)).limit(1) : [];
    if (!found[0]) throw new ValidationError("The selected collection no longer exists");
  } else if (input.linkType === "node") {
    linkNodeId = input.linkNodeId ?? null;
    const found = linkNodeId ? await db.select({ id: nodes.id }).from(nodes).where(eq(nodes.id, linkNodeId)).limit(1) : [];
    if (!found[0]) throw new ValidationError("The selected page no longer exists");
  } else if (input.linkType === "url") {
    linkUrl = (input.linkUrl ?? "").trim();
  }

  return { mediaId, linkTreeId, linkNodeId, linkUrl };
}

export async function createShowcaseCard(input: ShowcaseCardInput) {
  const db = getDb();
  const refs = await validateCardReferences(input);
  const maxRow = await db.select({ max: sql<number>`coalesce(max(${showcaseCards.position}), -1)` }).from(showcaseCards);
  const position = Number(maxRow[0]?.max ?? -1) + 1;
  const [created] = await db
    .insert(showcaseCards)
    .values({
      title: input.title,
      subtitle: input.subtitle ?? "",
      description: input.description ?? "",
      mediaId: refs.mediaId,
      linkType: input.linkType ?? "none",
      linkUrl: refs.linkUrl,
      linkTreeId: refs.linkTreeId,
      linkNodeId: refs.linkNodeId,
      isPublished: input.isPublished ?? true,
      position,
    })
    .returning();
  revalidatePublic();
  return created!;
}

export async function updateShowcaseCard(id: string, input: ShowcaseCardInput) {
  const db = getDb();
  const existing = await db.select({ id: showcaseCards.id }).from(showcaseCards).where(eq(showcaseCards.id, id)).limit(1);
  if (!existing[0]) throw new NotFoundError("Card not found");
  const refs = await validateCardReferences(input);
  const [updated] = await db
    .update(showcaseCards)
    .set({
      title: input.title,
      subtitle: input.subtitle ?? "",
      description: input.description ?? "",
      mediaId: refs.mediaId,
      linkType: input.linkType ?? "none",
      linkUrl: refs.linkUrl,
      linkTreeId: refs.linkTreeId,
      linkNodeId: refs.linkNodeId,
      isPublished: input.isPublished ?? true,
      updatedAt: new Date(),
    })
    .where(eq(showcaseCards.id, id))
    .returning();
  revalidatePublic();
  return updated!;
}

export async function deleteShowcaseCard(id: string): Promise<void> {
  const db = getDb();
  const existing = await db.select({ id: showcaseCards.id }).from(showcaseCards).where(eq(showcaseCards.id, id)).limit(1);
  if (!existing[0]) throw new NotFoundError("Card not found");
  await db.delete(showcaseCards).where(eq(showcaseCards.id, id));
  revalidatePublic();
}

export async function reorderShowcaseCards(orderedIds: string[]): Promise<void> {
  const db = getDb();
  const existing = await db.select({ id: showcaseCards.id }).from(showcaseCards);
  const current = new Set(existing.map((e) => e.id));
  if (orderedIds.length !== current.size || orderedIds.some((id) => !current.has(id))) {
    throw new ValidationError("The list changed in another tab. Reload and try again.");
  }
  await db.transaction(async (tx) => {
    for (let i = 0; i < orderedIds.length; i++) {
      await tx.update(showcaseCards).set({ position: i, updatedAt: new Date() }).where(eq(showcaseCards.id, orderedIds[i]!));
    }
  });
  revalidatePublic();
}

export async function setShowcaseCardPublished(id: string, isPublished: boolean): Promise<void> {
  const db = getDb();
  await db.update(showcaseCards).set({ isPublished, updatedAt: new Date() }).where(eq(showcaseCards.id, id));
  revalidatePublic();
}
