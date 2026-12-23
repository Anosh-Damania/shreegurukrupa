import { eq, sql } from "drizzle-orm";
import { getDb, type Database } from "@/lib/db";
import { trees, type Tree } from "@/lib/db/schema";
import { NotFoundError } from "@/lib/domain/errors";
import { ensureSlug, isReservedSlug } from "@/lib/domain/slug";
import type { TreeInput } from "@/lib/validation/schemas";
import { revalidatePublic } from "@/lib/cache";

async function uniqueTreeSlug(db: Database, requested: string, name: string, excludeId?: string): Promise<string> {
  const base = ensureSlug(requested || name, "collection");
  for (let i = 1; i < 1000; i++) {
    const candidate = i === 1 ? base : `${base}-${i}`;
    const rows = await db.select({ id: trees.id }).from(trees).where(eq(trees.slug, candidate)).limit(1);
    if (!rows[0] || rows[0].id === excludeId) return candidate;
  }
  return `${base}-${Date.now()}`;
}

export async function createTree(input: TreeInput): Promise<Tree> {
  const db = getDb();
  const slug = await uniqueTreeSlug(db, input.slug ?? "", input.name);
  // Append at the end of the navigation order.
  const maxRows = await db.select({ max: sql<number>`coalesce(max(${trees.position}), -1)` }).from(trees);
  const position = Number(maxRows[0]?.max ?? -1) + 1;
  const [created] = await db
    .insert(trees)
    .values({
      name: input.name,
      slug,
      description: input.description ?? "",
      isPublished: input.isPublished ?? true,
      position,
    })
    .returning();
  revalidatePublic();
  return created!;
}

export async function updateTree(id: string, input: TreeInput): Promise<Tree> {
  const db = getDb();
  const existing = await db.select().from(trees).where(eq(trees.id, id)).limit(1);
  if (!existing[0]) throw new NotFoundError("Collection not found");
  // Keep the existing slug when the owner leaves the field blank and did not rename.
  const slug = input.slug ? await uniqueTreeSlug(db, input.slug, input.name, id) : existing[0].slug;
  const [updated] = await db
    .update(trees)
    .set({
      name: input.name,
      slug,
      description: input.description ?? "",
      isPublished: input.isPublished ?? true,
      updatedAt: new Date(),
    })
    .where(eq(trees.id, id))
    .returning();
  revalidatePublic();
  return updated!;
}

export async function deleteTree(id: string): Promise<void> {
  const db = getDb();
  const existing = await db.select({ id: trees.id }).from(trees).where(eq(trees.id, id)).limit(1);
  if (!existing[0]) throw new NotFoundError("Collection not found");
  await db.delete(trees).where(eq(trees.id, id));
  revalidatePublic();
}

export async function reorderTrees(orderedIds: string[]): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    for (let i = 0; i < orderedIds.length; i++) {
      await tx.update(trees).set({ position: i, updatedAt: new Date() }).where(eq(trees.id, orderedIds[i]!));
    }
  });
  revalidatePublic();
}

export async function getTreeOrThrow(id: string): Promise<Tree> {
  const db = getDb();
  const rows = await db.select().from(trees).where(eq(trees.id, id)).limit(1);
  if (!rows[0]) throw new NotFoundError("Collection not found");
  return rows[0];
}

/** True when the slug is reserved at the top level of a tree. */
export function isTopLevelReserved(slug: string): boolean {
  return isReservedSlug(slug);
}
