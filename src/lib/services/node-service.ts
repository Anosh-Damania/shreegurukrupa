import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, type Database } from "@/lib/db";
import {
  media,
  nodeMedia,
  nodeRedirects,
  nodes,
  productProfiles,
  trees,
  type Node,
  type NodeKind,
} from "@/lib/db/schema";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/domain/errors";
import { ensureSlug, slugify } from "@/lib/domain/slug";
import {
  collectSubtreeIds,
  computePathFromFlat,
  isDescendant as isDescendantInForest,
  buildTree,
} from "@/lib/domain/tree";
import { normalizeSpecifications } from "@/lib/domain/text";
import type { NodeInput } from "@/lib/validation/schemas";
import { revalidatePublic } from "@/lib/cache";

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

async function loadTreeNodes(db: Database, treeId: string): Promise<Node[]> {
  return db.select().from(nodes).where(eq(nodes.treeId, treeId));
}

async function getNodeInTx(db: Database, id: string): Promise<Node> {
  const rows = await db.select().from(nodes).where(eq(nodes.id, id)).limit(1);
  if (!rows[0]) throw new NotFoundError("Page not found");
  return rows[0];
}

/** Find a free sibling slug by appending -2, -3, ... when the requested one is taken. */
async function uniqueSiblingSlug(
  db: Database,
  treeId: string,
  parentId: string | null,
  requested: string,
  excludeId?: string,
): Promise<string> {
  const base = requested;
  for (let i = 1; i < 1000; i++) {
    const candidate = i === 1 ? base : `${base}-${i}`;
    const parentCondition = parentId ? eq(nodes.parentId, parentId) : sql`${nodes.parentId} is null`;
    const rows = await db
      .select({ id: nodes.id })
      .from(nodes)
      .where(and(eq(nodes.treeId, treeId), parentCondition, eq(nodes.slug, candidate)))
      .limit(1);
    if (!rows[0] || rows[0].id === excludeId) return candidate;
  }
  return `${base}-${Date.now()}`;
}

function hasExplicitSlug(inputSlug: string | undefined): boolean {
  return typeof inputSlug === "string" && inputSlug.trim().length > 0;
}

/**
 * Record 308 redirects for a node and every descendant after a move or rename. Old paths
 * are computed before the change and stored against node ids, so redirects survive later
 * edits to the target.
 */
async function recordRedirectsForSubtree(
  db: Database,
  freshNodes: Node[],
  subtreeRootId: string,
  oldPathsByNodeId: Map<string, string>,
): Promise<void> {
  const ids = collectSubtreeIds(freshNodes, subtreeRootId);
  const values: { treeId: string; oldPath: string; nodeId: string }[] = [];
  for (const id of ids) {
    const oldPath = oldPathsByNodeId.get(id);
    if (!oldPath) continue;
    const node = freshNodes.find((n) => n.id === id);
    if (!node) continue;
    const newPath = computePathFromFlat(freshNodes, id)?.join("/");
    if (!newPath || newPath === oldPath) continue;
    values.push({ treeId: node.treeId, oldPath, nodeId: id });
  }
  for (const value of values) {
    // A path that is live again must not be redirected; drop any stale redirect claiming it.
    const live = freshNodes.find(
      (n) => n.treeId === value.treeId && computePathFromFlat(freshNodes, n.id)?.join("/") === value.oldPath,
    );
    if (live && live.id !== value.nodeId) continue;
    await db
      .insert(nodeRedirects)
      .values(value)
      .onConflictDoUpdate({
        target: [nodeRedirects.treeId, nodeRedirects.oldPath],
        set: { nodeId: value.nodeId },
      });
  }
}

/* -------------------------------------------------------------------------- */
/*  Create                                                                     */
/* -------------------------------------------------------------------------- */

export async function createNode(input: NodeInput): Promise<Node> {
  const db = getDb();
  const tree = await db.select().from(trees).where(eq(trees.id, input.treeId)).limit(1);
  if (!tree[0]) throw new NotFoundError("Collection not found");

  let parent: Node | null = null;
  if (input.parentId) {
    parent = await getNodeInTx(db, input.parentId);
    if (parent.treeId !== input.treeId) throw new ValidationError("Parent belongs to a different collection");
    if (parent.kind === "product") throw new ValidationError("A product is a leaf and cannot contain other pages");
  }

  const rawSlug = hasExplicitSlug(input.slug) ? input.slug! : input.name;
  const slug = await uniqueSiblingSlug(db, input.treeId, input.parentId ?? null, ensureSlug(rawSlug, input.kind));

  const maxRow = await db
    .select({ max: sql<number>`coalesce(max(${nodes.position}), -1)` })
    .from(nodes)
    .where(
      and(
        eq(nodes.treeId, input.treeId),
        input.parentId ? eq(nodes.parentId, input.parentId) : sql`${nodes.parentId} is null`,
      ),
    );
  const position = Number(maxRow[0]?.max ?? -1) + 1;

  const created = await db.transaction(async (tx) => {
    const [node] = await tx
      .insert(nodes)
      .values({
        treeId: input.treeId,
        parentId: input.parentId ?? null,
        kind: input.kind,
        name: input.name,
        slug,
        description: input.description ?? "",
        position,
        isPublished: input.isPublished ?? true,
        isFeatured: input.kind === "product" ? (input.isFeatured ?? false) : false,
        coverMediaId: input.coverMediaId ?? null,
      })
      .returning();
    if (input.kind === "product") {
      await tx.insert(productProfiles).values({
        nodeId: node!.id,
        sku: input.sku ?? "",
        priceDisplay: input.priceDisplay ?? "",
        specifications: normalizeSpecifications(input.specifications),
      });
    }
    await replaceGallery(tx as unknown as Database, node!.id, input.galleryMediaIds ?? []);
    return node!;
  });

  revalidatePublic();
  return created;
}

/* -------------------------------------------------------------------------- */
/*  Update                                                                     */
/* -------------------------------------------------------------------------- */

export async function updateNode(id: string, input: NodeInput): Promise<Node> {
  const db = getDb();
  const existing = await getNodeInTx(db, id);
  if (existing.treeId !== input.treeId) throw new ValidationError("A page cannot move between collections from the edit form");

  let desiredParentId: string | null = input.parentId ?? null;
  if (desiredParentId === id) throw new ValidationError("A page cannot be its own parent");
  if (desiredParentId) {
    const parent = await getNodeInTx(db, desiredParentId);
    if (parent.treeId !== existing.treeId) throw new ValidationError("Parent belongs to a different collection");
  }

  // If the kind changed, the leaf invariant must hold: a product with children cannot
  // turn into a product, and a cluster turning into a product must not keep children.
  const kindChanged = existing.kind !== input.kind;
  if (kindChanged) {
    const children = await db.select({ id: nodes.id }).from(nodes).where(eq(nodes.parentId, id)).limit(1);
    if (input.kind === "product" && children[0]) {
      throw new ValidationError("This page has children, so it cannot become a product. Move or delete its children first.");
    }
    if (existing.kind === "product") {
      // A product could not have children (DB trigger), so becoming a cluster is always allowed.
      desiredParentId = input.parentId ?? null;
    }
  }

  // Moving under one of our own descendants would create a cycle.
  if (desiredParentId && desiredParentId !== existing.parentId) {
    const treeNodes = await loadTreeNodes(db, existing.treeId);
    const forest = buildTree(treeNodes);
    if (desiredParentId === id || isDescendantInForest(forest, id, desiredParentId)) {
      throw new ValidationError("A page cannot be moved under itself or one of its descendants");
    }
    const newParent = treeNodes.find((n) => n.id === desiredParentId);
    if (!newParent || newParent.kind !== "cluster") {
      throw new ValidationError("Pages can only be moved under a cluster");
    }
  }

  const moved = desiredParentId !== existing.parentId;
  let slug = existing.slug;
  if (hasExplicitSlug(input.slug) && slugify(input.slug!) !== existing.slug) {
    slug = await uniqueSiblingSlug(db, existing.treeId, desiredParentId, ensureSlug(slugify(input.slug!), input.kind), id);
  } else if (moved) {
    // Moving to a new parent: avoid a sibling slug clash by auto-suffixing the existing slug.
    slug = await uniqueSiblingSlug(db, existing.treeId, desiredParentId, existing.slug, id);
  }

  // Remember paths before the change so descendants and this node get redirects.
  const before = await loadTreeNodes(db, existing.treeId);
  const beforePaths = new Map<string, string>();
  for (const n of collectSubtreeIds(before, id)) {
    const p = computePathFromFlat(before, n);
    if (p) beforePaths.set(n, p.join("/"));
  }

  const updated = await db.transaction(async (tx) => {
    // When moving, append to the end of the destination's children.
    let position = existing.position;
    if (moved) {
      const maxRow = await tx
        .select({ max: sql<number>`coalesce(max(${nodes.position}), -1)` })
        .from(nodes)
        .where(
          and(
            eq(nodes.treeId, existing.treeId),
            desiredParentId ? eq(nodes.parentId, desiredParentId) : sql`${nodes.parentId} is null`,
          ),
        );
      position = Number(maxRow[0]?.max ?? -1) + 1;
    }

    const [row] = await tx
      .update(nodes)
      .set({
        parentId: desiredParentId,
        kind: input.kind,
        name: input.name,
        slug,
        description: input.description ?? "",
        position,
        isPublished: input.isPublished ?? true,
        isFeatured: input.kind === "product" ? (input.isFeatured ?? false) : false,
        coverMediaId: input.coverMediaId ?? null,
        updatedAt: new Date(),
      })
      .where(eq(nodes.id, id))
      .returning();

    if (input.kind === "product") {
      await tx
        .insert(productProfiles)
        .values({
          nodeId: id,
          sku: input.sku ?? "",
          priceDisplay: input.priceDisplay ?? "",
          specifications: normalizeSpecifications(input.specifications),
        })
        .onConflictDoUpdate({
          target: productProfiles.nodeId,
          set: {
            sku: input.sku ?? "",
            priceDisplay: input.priceDisplay ?? "",
            specifications: normalizeSpecifications(input.specifications),
            updatedAt: new Date(),
          },
        });
    } else {
      await tx.delete(productProfiles).where(eq(productProfiles.nodeId, id));
    }

    if (input.galleryMediaIds !== undefined) {
      await replaceGallery(tx as unknown as Database, id, input.galleryMediaIds);
    }

    if (moved || slug !== existing.slug) {
      const after = await loadTreeNodes(tx as unknown as Database, existing.treeId);
      await recordRedirectsForSubtree(tx as unknown as Database, after, id, beforePaths);
    }

    return row!;
  });

  revalidatePublic();
  return updated;
}

/** Replace a node's ordered gallery with the given media ids (ignoring unknown ids). */
async function replaceGallery(db: Database, nodeId: string, mediaIds: string[]): Promise<void> {
  const unique = [...new Set(mediaIds)];
  let validIds: string[] = [];
  if (unique.length > 0) {
    const found = await db.select({ id: media.id }).from(media).where(inArray(media.id, unique));
    validIds = unique.filter((id) => found.some((f) => f.id === id));
  }
  await db.delete(nodeMedia).where(eq(nodeMedia.nodeId, nodeId));
  if (validIds.length > 0) {
    await db.insert(nodeMedia).values(validIds.map((mediaId, index) => ({ nodeId, mediaId, position: index })));
  }
}

/* -------------------------------------------------------------------------- */
/*  Delete                                                                     */
/* -------------------------------------------------------------------------- */

/** Delete a node and its entire subtree (FK cascade). Returns the number of removed nodes. */
export async function deleteNode(id: string): Promise<number> {
  const db = getDb();
  const existing = await getNodeInTx(db, id);
  const treeNodes = await loadTreeNodes(db, existing.treeId);
  const ids = collectSubtreeIds(treeNodes, id);
  // Removing the subtree also removes any redirect that pointed at those nodes.
  await db.transaction(async (tx) => {
    await tx.delete(nodeRedirects).where(inArray(nodeRedirects.nodeId, ids));
    await tx.delete(nodes).where(eq(nodes.id, id));
  });
  revalidatePublic();
  return ids.length;
}

/* -------------------------------------------------------------------------- */
/*  Move / reorder / publish                                                   */
/* -------------------------------------------------------------------------- */

export async function moveNode(nodeId: string, newParentId: string | null, position?: number): Promise<Node> {
  const db = getDb();
  const node = await getNodeInTx(db, nodeId);
  if (newParentId === nodeId) throw new ValidationError("A page cannot be its own parent");
  if (newParentId) {
    const parent = await getNodeInTx(db, newParentId);
    if (parent.treeId !== node.treeId) throw new ValidationError("Pages can only move within the same collection");
    if (parent.kind !== "cluster") throw new ValidationError("Pages can only be moved under a cluster");
  }
  if (newParentId === node.parentId) {
    // Same parent: this is a reorder, fall through to position handling.
  }

  const treeNodes = await loadTreeNodes(db, node.treeId);
  const forest = buildTree(treeNodes);
  if (newParentId && isDescendantInForest(forest, nodeId, newParentId)) {
    throw new ValidationError("A page cannot be moved under itself or one of its descendants");
  }

  const beforePaths = new Map<string, string>();
  for (const n of collectSubtreeIds(treeNodes, nodeId)) {
    const p = computePathFromFlat(treeNodes, n);
    if (p) beforePaths.set(n, p.join("/"));
  }

  const updated = await db.transaction(async (tx) => {
    const siblings = await tx
      .select({ id: nodes.id, slug: nodes.slug })
      .from(nodes)
      .where(
        and(
          eq(nodes.treeId, node.treeId),
          newParentId ? eq(nodes.parentId, newParentId) : sql`${nodes.parentId} is null`,
        ),
      );
    // Siblings in the destination, excluding the node itself, in current order.
    const ordered = siblings.filter((s) => s.id !== nodeId).map((s) => s.id);
    const insertAt = position === undefined ? ordered.length : Math.max(0, Math.min(position, ordered.length));
    ordered.splice(insertAt, 0, nodeId);

    // If the slug collides with a sibling in the destination, suffix the moved node.
    let slug = node.slug;
    const taken = new Set(siblings.filter((s) => s.id !== nodeId).map((s) => s.slug));
    if (taken.has(slug)) {
      let i = 2;
      while (taken.has(`${slug}-${i}`)) i++;
      slug = `${slug}-${i}`;
    }

    await tx
      .update(nodes)
      .set({ parentId: newParentId, slug, updatedAt: new Date() })
      .where(eq(nodes.id, nodeId));
    for (let i = 0; i < ordered.length; i++) {
      await tx.update(nodes).set({ position: i }).where(eq(nodes.id, ordered[i]!));
    }

    if (newParentId !== node.parentId || slug !== node.slug) {
      const after = await loadTreeNodes(tx as unknown as Database, node.treeId);
      await recordRedirectsForSubtree(tx as unknown as Database, after, nodeId, beforePaths);
    }

    const [row] = await tx.select().from(nodes).where(eq(nodes.id, nodeId));
    return row!;
  });

  revalidatePublic();
  return updated;
}

/**
 * Persist a drag-and-drop ordering for the children of one parent.
 * The ids must be exactly the current children of that parent; mismatch is rejected so
 * two admins reordering concurrently cannot silently drop a node from the order.
 */
export async function reorderNodes(treeId: string, parentId: string | null, orderedIds: string[]): Promise<void> {
  const db = getDb();
  const parentCondition = parentId ? eq(nodes.parentId, parentId) : sql`${nodes.parentId} is null`;
  const children = await db
    .select({ id: nodes.id })
    .from(nodes)
    .where(and(eq(nodes.treeId, treeId), parentCondition));
  const currentIds = new Set(children.map((c) => c.id));
  if (orderedIds.length !== currentIds.size || orderedIds.some((id) => !currentIds.has(id))) {
    throw new ConflictError("The list changed in another tab. Reload and try again.");
  }
  await db.transaction(async (tx) => {
    for (let i = 0; i < orderedIds.length; i++) {
      await tx.update(nodes).set({ position: i, updatedAt: new Date() }).where(eq(nodes.id, orderedIds[i]!));
    }
  });
  revalidatePublic();
}

export async function setNodePublished(id: string, isPublished: boolean): Promise<void> {
  const db = getDb();
  await getNodeInTx(db, id);
  await db.update(nodes).set({ isPublished, updatedAt: new Date() }).where(eq(nodes.id, id));
  revalidatePublic();
}

export async function setNodeKind(id: string, kind: NodeKind): Promise<void> {
  const db = getDb();
  const existing = await getNodeInTx(db, id);
  if (existing.kind === kind) return;
  if (kind === "product") {
    const children = await db.select({ id: nodes.id }).from(nodes).where(eq(nodes.parentId, id)).limit(1);
    if (children[0]) throw new ValidationError("A page with children cannot become a product");
  }
  await db.transaction(async (tx) => {
    await tx.update(nodes).set({ kind, isFeatured: kind === "product" ? existing.isFeatured : false, updatedAt: new Date() }).where(eq(nodes.id, id));
    if (kind === "product") {
      await tx.insert(productProfiles).values({ nodeId: id }).onConflictDoNothing();
    } else {
      await tx.delete(productProfiles).where(eq(productProfiles.nodeId, id));
    }
  });
  revalidatePublic();
}
