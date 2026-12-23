import { unstable_cache } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  media,
  nodeMedia,
  nodeRedirects,
  nodes,
  productProfiles,
  showcaseCards as showcaseCardsTable,
  siteSettings,
  trees,
  type Media,
  type ShowcaseCard,
  type SiteSettings,
  type Tree,
} from "@/lib/db/schema";
import {
  ancestorsOf,
  buildTree,
  collectProducts,
  findNode,
  pruneUnpublished,
  resolvePath,
  type NodeWithChildren,
  type TreeNode,
} from "@/lib/domain/tree";
import { CACHE_TAGS, PUBLIC_REVALIDATE_SECONDS } from "@/lib/cache";
import { LISTING_PAGE_SIZE, paginateListing, type ListingPage } from "@/lib/domain/listing";
import { defaultSettings } from "@/lib/services/settings-service";

/* -------------------------------------------------------------------------- */
/*  Cached snapshot of all public content                                      */
/* -------------------------------------------------------------------------- */

export interface PublicProfile {
  sku: string;
  priceDisplay: string;
  specifications: Record<string, string>;
}

/**
 * `unstable_cache` round-trips its value through JSON, so `Date` fields come back as ISO
 * strings. This type mirrors that faithfully instead of pretending they are still Dates.
 */
export type Cached<T> = T extends Date
  ? string
  : T extends Array<infer U>
    ? Array<Cached<U>>
    : T extends object
      ? { [K in keyof T]: Cached<T[K]> }
      : T;

export type CachedMedia = Cached<Media>;
export type CachedTree = Cached<Tree>;
export type CachedSiteSettings = Cached<SiteSettings>;

/**
 * Everything the public site needs, loaded in one round of queries and cached as JSON.
 */
export interface PublicSnapshot {
  settings: Cached<SiteSettings>;
  trees: CachedTree[];
  nodes: TreeNode[];
  media: CachedMedia[];
  profiles: Record<string, PublicProfile>;
  gallery: Record<string, string[]>;
  cards: Array<Cached<ShowcaseCard>>;
}

function normalizeSpecs(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) out[k] = String(v ?? "");
  return out;
}

export const getPublicSnapshot = unstable_cache(
  async (): Promise<PublicSnapshot> => {
    const db = getDb();
    const [settingsRows, treeRows, nodeRows, profileRows, mediaRows, galleryRows, cardRows] = await Promise.all([
      db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1),
      db.select().from(trees),
      db.select().from(nodes),
      db.select().from(productProfiles),
      db.select().from(media),
      db.select().from(nodeMedia),
      db.select().from(showcaseCardsTable),
    ]);
    const profiles: Record<string, PublicProfile> = {};
    for (const p of profileRows) {
      profiles[p.nodeId] = { sku: p.sku, priceDisplay: p.priceDisplay, specifications: normalizeSpecs(p.specifications) };
    }
    const gallery: Record<string, string[]> = {};
    for (const g of [...galleryRows].sort((a, b) => a.position - b.position)) {
      (gallery[g.nodeId] ??= []).push(g.mediaId);
    }
    // Dates serialise to ISO strings once cached; the cast records that wire reality.
    return {
      settings: settingsRows[0] ?? defaultSettings(),
      trees: treeRows,
      nodes: nodeRows as TreeNode[],
      media: mediaRows,
      profiles,
      gallery,
      cards: cardRows,
    } as unknown as PublicSnapshot;
  },
  ["public-snapshot-v1"],
  {
    tags: [CACHE_TAGS.settings, CACHE_TAGS.cards, CACHE_TAGS.trees, CACHE_TAGS.catalog],
    revalidate: PUBLIC_REVALIDATE_SECONDS,
  },
);

/* -------------------------------------------------------------------------- */
/*  Lookup helpers over a snapshot                                             */
/* -------------------------------------------------------------------------- */

export function publishedTrees(snapshot: PublicSnapshot): CachedTree[] {
  return snapshot.trees
    .filter((t) => t.isPublished)
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
}

export function mediaMap(snapshot: PublicSnapshot): Map<string, CachedMedia> {
  return new Map(snapshot.media.map((m) => [m.id, m]));
}

function flatForTree(snapshot: PublicSnapshot, treeId: string): TreeNode[] {
  return snapshot.nodes.filter((n) => n.treeId === treeId);
}

/** Published-only forest for a tree: unpublished clusters hide their whole subtree. */
export function publicForest(flat: TreeNode[]): NodeWithChildren[] {
  return pruneUnpublished(buildTree(flat));
}

/** Slugs from the top of the tree down to the given node, using the pruned forest. */
export function hrefSegments(forest: NodeWithChildren[], id: string): string[] {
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

export interface PublicCard {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  media: CachedMedia | null;
  href: string | null;
}

/**
 * Resolve a card's link to an href. Cards pointing at unpublished or deleted content
 * degrade to a non-clickable card instead of a broken link.
 */
export function resolveCardHref(card: Cached<ShowcaseCard>, snapshot: PublicSnapshot): string | null {
  if (card.linkType === "url") {
    const url = card.linkUrl.trim();
    return url || null;
  }
  const tree = card.linkTreeId ? snapshot.trees.find((t) => t.id === card.linkTreeId) : undefined;
  if (!tree || !tree.isPublished) return null;
  if (card.linkType === "tree") return `/${tree.slug}`;
  if (card.linkType === "node") {
    if (!card.linkNodeId) return null;
    // The link is tied to `linkTreeId`; the node must resolve inside *that* tree's
    // published forest (a node from another tree is never a valid target).
    const forest = publicForest(flatForTree(snapshot, tree.id));
    const found = findNode(forest, card.linkNodeId);
    if (!found) return null;
    const segments = hrefSegments(forest, card.linkNodeId);
    return segments.length ? `/${tree.slug}/${segments.join("/")}` : null;
  }
  return null;
}

export interface HomeProduct {
  id: string;
  name: string;
  href: string;
  cover: CachedMedia | null;
  priceDisplay: string;
  description: string;
}

export interface HomeData {
  settings: Cached<SiteSettings>;
  cards: PublicCard[];
  trees: CachedTree[];
  heroMedia: CachedMedia | null;
  storyMedia: CachedMedia | null;
  featuredProducts: HomeProduct[];
}

export async function getHomeData(): Promise<HomeData> {
  const snapshot = await getPublicSnapshot();
  const media = mediaMap(snapshot);
  const cards = snapshot.cards
    .filter((c) => c.isPublished)
    .sort((a, b) => a.position - b.position)
    .map((c) => ({
      id: c.id,
      title: c.title,
      subtitle: c.subtitle,
      description: c.description,
      media: c.mediaId ? (media.get(c.mediaId) ?? null) : null,
      href: resolveCardHref(c, snapshot),
    }));

  const featured: HomeProduct[] = [];
  for (const tree of publishedTrees(snapshot)) {
    const forest = publicForest(flatForTree(snapshot, tree.id));
    const walk = (items: NodeWithChildren[]) => {
      for (const item of items) {
        if (item.kind === "product" && item.isFeatured) {
          const segs = hrefSegments(forest, item.id);
          if (segs.length > 0) {
            featured.push({
              id: item.id,
              name: item.name,
              href: `/${tree.slug}/${segs.join("/")}`,
              cover: item.coverMediaId ? (media.get(item.coverMediaId) ?? null) : null,
              priceDisplay: snapshot.profiles[item.id]?.priceDisplay ?? "",
              description: item.description,
            });
          }
        }
        walk(item.children);
      }
    };
    walk(forest);
  }

  return {
    settings: snapshot.settings,
    cards,
    trees: publishedTrees(snapshot),
    heroMedia: snapshot.settings.heroMediaId ? (media.get(snapshot.settings.heroMediaId) ?? null) : null,
    storyMedia: snapshot.settings.storyMediaId ? (media.get(snapshot.settings.storyMediaId) ?? null) : null,
    featuredProducts: featured.slice(0, 8),
  };
}

export interface TreeNavItem {
  name: string;
  slug: string;
  description: string;
  children: Array<{ name: string; slug: string }>;
}

/** Top navigation: published trees with their first-level published clusters. */
export async function getNavigation(): Promise<TreeNavItem[]> {
  const snapshot = await getPublicSnapshot();
  return publishedTrees(snapshot).map((tree) => {
    const forest = publicForest(flatForTree(snapshot, tree.id));
    return {
      name: tree.name,
      slug: tree.slug,
      description: tree.description,
      children: forest.map((c) => ({ name: c.name, slug: c.slug })),
    };
  });
}

export interface PublicCardItem {
  id: string;
  kind: "cluster" | "product";
  name: string;
  slug: string;
  description: string;
  href: string;
  cover: CachedMedia | null;
  priceDisplay: string;
  childCount: number;
  productCount: number;
  isFeatured: boolean;
}

function toCardItem(
  treeSlug: string,
  parentSegments: string[],
  node: NodeWithChildren,
  snapshot: PublicSnapshot,
  media: Map<string, CachedMedia>,
): PublicCardItem {
  return {
    id: node.id,
    kind: node.kind,
    name: node.name,
    slug: node.slug,
    description: node.description,
    href: `/${treeSlug}/${[...parentSegments, node.slug].join("/")}`,
    cover: node.coverMediaId ? (media.get(node.coverMediaId) ?? null) : null,
    priceDisplay: snapshot.profiles[node.id]?.priceDisplay ?? "",
    childCount: node.children.length,
    productCount: node.kind === "product" ? 1 : collectProducts(node).length,
    isFeatured: node.isFeatured,
  };
}

export type TreePageData =
  | { kind: "tree"; tree: CachedTree; children: PublicCardItem[] }
  | {
      kind: "cluster";
      tree: CachedTree;
      node: NodeWithChildren;
      ancestors: Array<{ name: string; href: string }>;
      children: PublicCardItem[];
    }
  | {
      kind: "product";
      tree: CachedTree;
      node: NodeWithChildren;
      ancestors: Array<{ name: string; href: string }>;
      media: CachedMedia[];
      profile: PublicProfile | null;
      /** Other products / clusters under the same parent. */
      siblings: PublicCardItem[];
    };

/**
 * Children of a published tree or cluster as a page of cards, for incremental listing
 * loading. Returns null when the tree/path is unknown, hidden by publication state, or
 * resolves to a product (products have no children to page through).
 */
export async function getListingPage(
  treeSlug: string,
  segments: string[],
  offset: number,
  limit: number = LISTING_PAGE_SIZE,
  kind?: "cluster" | "product",
): Promise<ListingPage<PublicCardItem> | null> {
  return listingPageFromSnapshot(await getPublicSnapshot(), treeSlug, segments, offset, limit, kind);
}

/**
 * Pure version of `getListingPage` over an already-loaded snapshot (unit-testable, and the
 * exact same traversal rules the public pages use). See `getListingPage` for the contract.
 */
export function listingPageFromSnapshot(
  snapshot: PublicSnapshot,
  treeSlug: string,
  segments: string[],
  offset: number,
  limit: number = LISTING_PAGE_SIZE,
  kind?: "cluster" | "product",
): ListingPage<PublicCardItem> | null {
  const tree = snapshot.trees.find((t) => t.slug === treeSlug);
  if (!tree || !tree.isPublished) return null;
  const flat = flatForTree(snapshot, tree.id);
  const forest = publicForest(flat);
  const media = mediaMap(snapshot);

  let children: NodeWithChildren[];
  let parentSegments: string[];
  if (segments.length === 0) {
    children = forest;
    parentSegments = [];
  } else {
    const resolved = resolvePath(flat, segments);
    if (!resolved) return null;
    const node = findNode(forest, resolved.node.id);
    if (!node || node.kind !== "cluster") return null;
    children = node.children;
    parentSegments = [...ancestorsOf(forest, node.id).map((a) => a.slug), node.slug];
  }

  const cards = children.map((c) => toCardItem(tree.slug, parentSegments, c, snapshot, media));
  return paginateListing(kind ? cards.filter((c) => c.kind === kind) : cards, offset, limit);
}

/**
 * Resolve `/{treeSlug}` or `/{treeSlug}/{...segments}` against the public snapshot.
 * Returns null when the tree or path is unknown or hidden by publication state.
 */
export async function getTreePage(treeSlug: string, segments: string[]): Promise<TreePageData | null> {
  const snapshot = await getPublicSnapshot();
  const tree = snapshot.trees.find((t) => t.slug === treeSlug);
  if (!tree || !tree.isPublished) return null;
  const flat = flatForTree(snapshot, tree.id);
  const forest = publicForest(flat);
  const media = mediaMap(snapshot);

  if (segments.length === 0) {
    return {
      kind: "tree",
      tree,
      children: forest.map((c) => toCardItem(tree.slug, [], c, snapshot, media)),
    };
  }

  const resolved = resolvePath(flat, segments);
  if (!resolved) return null;
  const node = findNode(forest, resolved.node.id);
  if (!node) return null;

  const ancestorNodes = ancestorsOf(forest, node.id);
  const ancestors = ancestorNodes.map((a, index) => ({
    name: a.name,
    href: `/${tree.slug}/${ancestorNodes
      .slice(0, index + 1)
      .map((x) => x.slug)
      .join("/")}`,
  }));
  const parentSegments = ancestorNodes.map((a) => a.slug);

  if (node.kind === "cluster") {
    const ownPath = [...parentSegments, node.slug];
    return {
      kind: "cluster",
      tree,
      node,
      ancestors,
      children: node.children.map((c) => toCardItem(tree.slug, ownPath, c, snapshot, media)),
    };
  }

  // Product: gather gallery media, cover first.
  const galleryIds = snapshot.gallery[node.id] ?? [];
  const ids = [...new Set([...(node.coverMediaId ? [node.coverMediaId] : []), ...galleryIds])];
  const productMedia = ids.map((id) => media.get(id)).filter((m): m is CachedMedia => Boolean(m));

  const parent = node.parentId ? findNode(forest, node.parentId) : null;
  const siblingNodes = parent ? parent.children.filter((c) => c.id !== node.id) : forest.filter((c) => c.id !== node.id);
  const siblings = siblingNodes.map((s) => toCardItem(tree.slug, parentSegments, s, snapshot, media));

  return {
    kind: "product",
    tree,
    node,
    ancestors,
    media: productMedia,
    profile: snapshot.profiles[node.id] ?? null,
    siblings,
  };
}

/**
 * If `segments` no longer resolves, check redirects for every prefix of the path and
 * return the node's current public path (so renamed/moved pages keep old links alive).
 */
export async function resolveRedirect(treeSlug: string, segments: string[]): Promise<string | null> {
  if (segments.length === 0) return null;
  const snapshot = await getPublicSnapshot();
  const tree = snapshot.trees.find((t) => t.slug === treeSlug);
  if (!tree || !tree.isPublished) return null;
  const db = getDb();
  for (let len = segments.length; len >= 1; len--) {
    const candidate = segments.slice(0, len).join("/");
    const rows = await db
      .select({ nodeId: nodeRedirects.nodeId })
      .from(nodeRedirects)
      .where(and(eq(nodeRedirects.treeId, tree.id), eq(nodeRedirects.oldPath, candidate)))
      .limit(1);
    const hit = rows[0];
    if (!hit) continue;
    const forest = publicForest(flatForTree(snapshot, tree.id));
    const targetSegs = hrefSegments(forest, hit.nodeId);
    if (targetSegs.length === 0) continue;
    const rest = segments.slice(len);
    return `/${tree.slug}/${[...targetSegs, ...rest].join("/")}`;
  }
  return null;
}

/** All published paths for the sitemap. */
export async function listPublicPaths(): Promise<string[]> {
  const snapshot = await getPublicSnapshot();
  const paths: string[] = ["/"];
  for (const tree of publishedTrees(snapshot)) {
    const forest = publicForest(flatForTree(snapshot, tree.id));
    paths.push(`/${tree.slug}`);
    const walk = (items: NodeWithChildren[]) => {
      for (const item of items) {
        const segs = hrefSegments(forest, item.id);
        if (segs.length > 0) paths.push(`/${tree.slug}/${segs.join("/")}`);
        walk(item.children);
      }
    };
    walk(forest);
  }
  return paths;
}

export interface SearchResult {
  name: string;
  href: string;
  kind: "cluster" | "product";
  cover: CachedMedia | null;
  description: string;
}

/** Search published nodes by name or description across all trees (case-insensitive contains). */
export async function searchPublic(query: string, limit = 24): Promise<SearchResult[]> {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const snapshot = await getPublicSnapshot();
  const media = mediaMap(snapshot);
  const out: SearchResult[] = [];
  for (const tree of publishedTrees(snapshot)) {
    const forest = publicForest(flatForTree(snapshot, tree.id));
    const walk = (items: NodeWithChildren[]) => {
      for (const item of items) {
        if (item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q)) {
          const segs = hrefSegments(forest, item.id);
          if (segs.length > 0) {
            out.push({
              name: item.name,
              href: `/${tree.slug}/${segs.join("/")}`,
              kind: item.kind,
              cover: item.coverMediaId ? (media.get(item.coverMediaId) ?? null) : null,
              description: item.description,
            });
          }
        }
        walk(item.children);
      }
    };
    walk(forest);
  }
  return out.slice(0, limit);
}
