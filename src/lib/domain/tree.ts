import type { NodeKind } from "@/lib/db/schema";

/**
 * Pure tree rules shared by the CMS, the public site and the tests.
 *
 * The data model is intentionally simple: a node is either a `cluster` (non-leaf) or a
 * `product` (leaf). Nothing in the schema stops a cluster from having no children yet,
 * or from containing a mix of clusters and products. That flexibility is a feature: the
 * store owner curates the hierarchy, the code never assumes a fixed depth.
 */

export interface TreeNode {
  id: string;
  treeId: string;
  parentId: string | null;
  kind: NodeKind;
  name: string;
  slug: string;
  description: string;
  position: number;
  isPublished: boolean;
  isFeatured: boolean;
  coverMediaId: string | null;
}

export interface Tree {
  id: string;
  name: string;
  slug: string;
  description: string;
  isPublished: boolean;
  position: number;
}

export interface NodeWithChildren extends TreeNode {
  children: NodeWithChildren[];
  /** 1-based depth relative to the tree root. Top-level nodes are depth 1. */
  depth: number;
}

/* -------------------------------------------------------------------------- */
/*  Ordering                                                                   */
/* -------------------------------------------------------------------------- */

export function compareSiblings(a: Pick<TreeNode, "position" | "name" | "id">, b: Pick<TreeNode, "position" | "name" | "id">): number {
  if (a.position !== b.position) return a.position - b.position;
  const byName = a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  if (byName !== 0) return byName;
  return a.id.localeCompare(b.id);
}

function sortRecursive(list: NodeWithChildren[]): NodeWithChildren[] {
  list.sort(compareSiblings);
  for (const item of list) sortRecursive(item.children);
  return list;
}

/* -------------------------------------------------------------------------- */
/*  Construction                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Build a forest from a flat list of nodes. Nodes whose parent is missing from the list
 * are promoted to roots so a partial query (e.g. children of a cluster) still renders.
 * Cycles are impossible to represent after this build because every node is attached
 * at most once; orphaned cycles are simply dropped.
 */
export function buildTree(flat: TreeNode[]): NodeWithChildren[] {
  const byId = new Map<string, NodeWithChildren>();
  for (const n of flat) {
    byId.set(n.id, { ...n, children: [], depth: 0 });
  }
  const roots: NodeWithChildren[] = [];
  for (const node of byId.values()) {
    const parent = node.parentId ? byId.get(node.parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  const assignDepth = (items: NodeWithChildren[], depth: number) => {
    for (const item of items) {
      item.depth = depth;
      assignDepth(item.children, depth + 1);
    }
  };
  sortRecursive(roots);
  assignDepth(roots, 1);
  return roots;
}

/** Flatten a tree back into depth-first order (parents before their children). */
export function flattenTree(forest: NodeWithChildren[]): NodeWithChildren[] {
  const out: NodeWithChildren[] = [];
  const walk = (items: NodeWithChildren[]) => {
    for (const item of items) {
      out.push(item);
      walk(item.children);
    }
  };
  walk(forest);
  return out;
}

/** Find a node anywhere in the forest by id. */
export function findNode(forest: NodeWithChildren[], id: string): NodeWithChildren | null {
  for (const item of forest) {
    if (item.id === id) return item;
    const hit = findNode(item.children, id);
    if (hit) return hit;
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/*  Paths and ancestry                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Path of slugs from the tree root to the node (inclusive), using only the nodes in
 * `forest`. Useful when an ancestor is unpublished: callers can hide such nodes.
 */
export function pathSegments(forest: NodeWithChildren[], id: string): string[] {
  const walk = (items: NodeWithChildren[], trail: string[]): string[] | null => {
    for (const item of items) {
      const next = [...trail, item.slug];
      if (item.id === id) return next;
      const hit = walk(item.children, next);
      if (hit) return hit;
    }
    return null;
  };
  return walk(forest, []) ?? [];
}

/**
 * Path of slugs computed directly from a flat list of nodes by following parentId links.
 * Works on any partial or full node list; protects against corrupt cycles.
 */
export function computePathFromFlat(flat: Pick<TreeNode, "id" | "parentId" | "slug">[], id: string): string[] | null {
  const byId = new Map(flat.map((n) => [n.id, n]));
  const segments: string[] = [];
  let current = byId.get(id);
  const seen = new Set<string>();
  while (current) {
    if (seen.has(current.id)) return null;
    seen.add(current.id);
    segments.unshift(current.slug);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return byId.has(id) ? segments : null;
}

/** All node ids in the subtree rooted at `id` (inclusive), computed from a flat list. */
export function collectSubtreeIds(flat: Pick<TreeNode, "id" | "parentId">[], id: string): string[] {
  const children = new Map<string, string[]>();
  for (const n of flat) {
    if (!n.parentId) continue;
    const list = children.get(n.parentId) ?? [];
    list.push(n.id);
    children.set(n.parentId, list);
  }
  const out: string[] = [];
  const stack = [id];
  const seen = new Set<string>();
  while (stack.length) {
    const cur = stack.pop()!;
    if (seen.has(cur)) continue;
    seen.add(cur);
    out.push(cur);
    for (const child of children.get(cur) ?? []) stack.push(child);
  }
  return out;
}

/**
 * Resolve a slug path inside a tree to a node, computed from a flat node list.
 * Returns `{ node, subtree }` where `subtree` contains the node and all its descendants,
 * or `null` when no node lives at that path.
 */
export function resolvePath<T extends Pick<TreeNode, "id" | "parentId" | "slug">>(flat: T[], segments: string[]): { node: T; subtree: T[] } | null {
  if (segments.length === 0) return null;
  const childrenOf = new Map<string | null, T[]>();
  for (const n of flat) {
    const key = n.parentId ?? null;
    const list = childrenOf.get(key) ?? [];
    list.push(n);
    childrenOf.set(key, list);
  }
  let current: T | undefined;
  let parentKey: string | null = null;
  for (const segment of segments) {
    const candidates: T[] = childrenOf.get(parentKey) ?? [];
    const matches: T[] = candidates.filter((n) => n.slug === segment);
    if (matches.length !== 1) return null;
    current = matches[0]!;
    parentKey = current.id;
  }
  if (!current) return null;
  const ids = new Set(collectSubtreeIds(flat, current.id));
  return { node: current, subtree: flat.filter((n) => ids.has(n.id)) };
}

/** Ancestors from the top-level parent down to the immediate parent (node itself excluded). */
export function ancestorsOf(forest: NodeWithChildren[], id: string): NodeWithChildren[] {
  const walk = (items: NodeWithChildren[], trail: NodeWithChildren[]): NodeWithChildren[] | null => {
    for (const item of items) {
      if (item.id === id) return trail;
      const hit = walk(item.children, [...trail, item]);
      if (hit) return hit;
    }
    return null;
  };
  return walk(forest, []) ?? [];
}

export function isDescendant(forest: NodeWithChildren[], ancestorId: string, candidateId: string): boolean {
  const ancestor = findNode(forest, ancestorId);
  if (!ancestor) return false;
  const stack = [...ancestor.children];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur.id === candidateId) return true;
    stack.push(...cur.children);
  }
  return false;
}

/* -------------------------------------------------------------------------- */
/*  Visibility                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * A node is visible on the public site when it and every ancestor is published.
 * An unpublished cluster hides its whole subtree without deleting anything.
 */
export function isEffectivelyPublished(forest: NodeWithChildren[], id: string): boolean {
  const trail = ancestorsOf(forest, id);
  const self = findNode(forest, id);
  if (!self) return false;
  return self.isPublished && trail.every((a) => a.isPublished);
}

/** Strip nodes that should not appear publicly, returning a new forest. */
export function pruneUnpublished(forest: NodeWithChildren[]): NodeWithChildren[] {
  const out: NodeWithChildren[] = [];
  for (const item of forest) {
    if (!item.isPublished) continue;
    const copy: NodeWithChildren = { ...item, children: pruneUnpublished(item.children) };
    out.push(copy);
  }
  return out;
}

/** All products under a cluster, descending through nested clusters. */
export function collectProducts(node: NodeWithChildren): NodeWithChildren[] {
  const out: NodeWithChildren[] = [];
  const walk = (n: NodeWithChildren) => {
    for (const child of n.children) {
      if (child.kind === "product") out.push(child);
      walk(child);
    }
  };
  walk(node);
  return out;
}

/** Cluster or product counts for admin display. */
export function subtreeStats(node: NodeWithChildren): { clusters: number; products: number; depth: number } {
  let clusters = 0;
  let products = 0;
  let depth = 1;
  const walk = (n: NodeWithChildren, d: number) => {
    depth = Math.max(depth, d);
    for (const child of n.children) {
      if (child.kind === "cluster") clusters++;
      else products++;
      walk(child, d + 1);
    }
  };
  walk(node, 1);
  return { clusters, products, depth };
}

/** Maximum number of nodes on any root-to-leaf path. */
export function treeHeight(forest: NodeWithChildren[]): number {
  let max = 0;
  for (const item of forest) max = Math.max(max, 1 + treeHeight(item.children));
  return max;
}

export function searchTree(forest: NodeWithChildren[], query: string): NodeWithChildren[] {
  const q = query.trim().toLowerCase();
  if (!q) return flattenTree(forest);
  return flattenTree(forest).filter(
    (n) => n.name.toLowerCase().includes(q) || n.slug.toLowerCase().includes(q),
  );
}
