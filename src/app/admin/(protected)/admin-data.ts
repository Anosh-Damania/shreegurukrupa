import { getDb } from "@/lib/db";
import { listMedia } from "@/lib/repositories/media";
import { listTrees } from "@/lib/repositories/trees";
import { listNodesByTree } from "@/lib/repositories/nodes";
import { buildTree, flattenTree, type NodeWithChildren } from "@/lib/domain/tree";
import { toMediaOption, type MediaOption, type NodeLinkOption, type TreeLinkOption } from "@/lib/domain/media-option";
import type { Media, Node } from "@/lib/db/schema";

/** All images as picker options, newest first. */
export async function getMediaOptions(limit = 300): Promise<MediaOption[]> {
  const rows = await listMedia(getDb(), limit);
  return rows.map(toMediaOption);
}

/** The raw media rows for the library screen. */
export async function getMediaLibrary(limit = 300): Promise<Media[]> {
  return listMedia(getDb(), limit);
}

export async function getTreeOptions(): Promise<TreeLinkOption[]> {
  const rows = await listTrees(getDb());
  return rows.map((t) => ({ id: t.id, name: t.name, slug: t.slug, isPublished: t.isPublished }));
}

/** Every page in every collection, in depth-first order, for "link to page" selects. */
export async function getNodeLinkOptions(): Promise<NodeLinkOption[]> {
  const db = getDb();
  const trees = await listTrees(db);
  const out: NodeLinkOption[] = [];
  for (const tree of trees) {
    const flat = await listNodesByTree(db, tree.id);
    for (const node of flattenTree(buildTree(flat))) {
      out.push({
        id: node.id,
        label: `${"— ".repeat(Math.max(0, node.depth - 1))}${node.name}`,
        depth: node.depth,
        kind: node.kind,
        treeId: tree.id,
        treeName: tree.name,
      });
    }
  }
  return out;
}

/** A collection's flat node list and derived forest for the recursive tree view. */
export async function getTreeForest(treeId: string): Promise<{ flat: Node[]; forest: NodeWithChildren[] }> {
  const flat = await listNodesByTree(getDb(), treeId);
  return { flat, forest: buildTree(flat) };
}

/** Cluster and product counts per tree for the collections overview. */
export async function getNodeCountsByTree(): Promise<Map<string, { clusters: number; products: number }>> {
  const db = getDb();
  const trees = await listTrees(db);
  const out = new Map<string, { clusters: number; products: number }>();
  for (const tree of trees) {
    const flat = await listNodesByTree(db, tree.id);
    out.set(tree.id, {
      clusters: flat.filter((n) => n.kind === "cluster").length,
      products: flat.filter((n) => n.kind === "product").length,
    });
  }
  return out;
}
