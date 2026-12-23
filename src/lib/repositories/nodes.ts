import { and, asc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/lib/db";
import {
  media,
  nodeMedia,
  nodeRedirects,
  nodes,
  productProfiles,
  type Media,
  type Node,
  type NodeKind,
  type ProductProfile,
} from "@/lib/db/schema";

export type NodeRow = Node;

export async function listNodesByTree(db: Database, treeId: string): Promise<Node[]> {
  return db.select().from(nodes).where(eq(nodes.treeId, treeId)).orderBy(asc(nodes.position), asc(nodes.name));
}

export async function listAllNodes(db: Database): Promise<Node[]> {
  return db.select().from(nodes).orderBy(asc(nodes.position), asc(nodes.name));
}

export async function getNodeById(db: Database, id: string): Promise<Node | null> {
  const rows = await db.select().from(nodes).where(eq(nodes.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getNodesByIds(db: Database, ids: string[]): Promise<Node[]> {
  if (ids.length === 0) return [];
  return db.select().from(nodes).where(inArray(nodes.id, ids));
}

export async function getProductProfile(db: Database, nodeId: string): Promise<ProductProfile | null> {
  const rows = await db.select().from(productProfiles).where(eq(productProfiles.nodeId, nodeId)).limit(1);
  return rows[0] ?? null;
}

export async function listProductProfiles(db: Database, nodeIds: string[]): Promise<ProductProfile[]> {
  if (nodeIds.length === 0) return [];
  return db.select().from(productProfiles).where(inArray(productProfiles.nodeId, nodeIds));
}

export interface NodeMediaWithMedia {
  nodeId: string;
  position: number;
  media: Media;
}

export async function listNodeMedia(db: Database, nodeId: string): Promise<NodeMediaWithMedia[]> {
  const rows = await db
    .select({ nodeId: nodeMedia.nodeId, position: nodeMedia.position, media })
    .from(nodeMedia)
    .innerJoin(media, eq(media.id, nodeMedia.mediaId))
    .where(eq(nodeMedia.nodeId, nodeId))
    .orderBy(asc(nodeMedia.position), asc(nodeMedia.createdAt));
  return rows;
}

/** Gallery images for many nodes in one query. Keyed by nodeId, each list ordered by position. */
export async function listNodeMediaForNodes(db: Database, nodeIds: string[]): Promise<Map<string, Media[]>> {
  const out = new Map<string, Media[]>();
  if (nodeIds.length === 0) return out;
  const rows = await db
    .select({ nodeId: nodeMedia.nodeId, position: nodeMedia.position, media })
    .from(nodeMedia)
    .innerJoin(media, eq(media.id, nodeMedia.mediaId))
    .where(inArray(nodeMedia.nodeId, nodeIds))
    .orderBy(asc(nodeMedia.position), asc(nodeMedia.createdAt));
  for (const row of rows) {
    const list = out.get(row.nodeId) ?? [];
    list.push(row.media);
    out.set(row.nodeId, list);
  }
  return out;
}

export async function findRedirect(db: Database, treeId: string, oldPath: string): Promise<string | null> {
  const rows = await db
    .select({ nodeId: nodeRedirects.nodeId })
    .from(nodeRedirects)
    .where(and(eq(nodeRedirects.treeId, treeId), eq(nodeRedirects.oldPath, oldPath)))
    .limit(1);
  return rows[0]?.nodeId ?? null;
}

export async function listRedirectsForTree(db: Database, treeId: string) {
  return db.select().from(nodeRedirects).where(eq(nodeRedirects.treeId, treeId));
}

export function isNodeKind(value: unknown): value is NodeKind {
  return value === "cluster" || value === "product";
}
