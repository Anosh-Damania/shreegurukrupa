import { asc, eq } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { nodes, trees, type Tree } from "@/lib/db/schema";

export async function listTrees(db: Database): Promise<Tree[]> {
  return db.select().from(trees).orderBy(asc(trees.position), asc(trees.name));
}

export async function listPublishedTrees(db: Database): Promise<Tree[]> {
  const rows = await listTrees(db);
  return rows.filter((t) => t.isPublished);
}

export async function getTreeById(db: Database, id: string): Promise<Tree | null> {
  const rows = await db.select().from(trees).where(eq(trees.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getTreeBySlug(db: Database, slug: string): Promise<Tree | null> {
  const rows = await db.select().from(trees).where(eq(trees.slug, slug)).limit(1);
  return rows[0] ?? null;
}

export async function countNodesInTree(db: Database, treeId: string): Promise<number> {
  const rows = await db.select({ id: nodes.id }).from(nodes).where(eq(nodes.treeId, treeId));
  return rows.length;
}
