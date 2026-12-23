import { describe, expect, it, vi } from "vitest";

// catalog-service imports `next/cache`; stub it so these pure helpers can run outside Next.
vi.mock("next/cache", () => ({
  unstable_cache: (fn: unknown) => fn,
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

import {
  hrefSegments,
  listingPageFromSnapshot,
  mediaMap,
  publicForest,
  publishedTrees,
  resolveCardHref,
  type PublicSnapshot,
} from "@/lib/services/catalog-service";
import type { Cached } from "@/lib/services/catalog-service";
import type { Media, Node, ShowcaseCard, SiteSettings, Tree } from "@/lib/db/schema";

const now = new Date("2026-01-01T00:00:00Z");
const iso = now.toISOString();

function tree(overrides: Partial<Cached<Tree>>): Cached<Tree> {
  return { id: "t1", name: "Silk", slug: "silk", description: "", isPublished: true, position: 0, createdAt: iso, updatedAt: iso, ...overrides };
}

function node(overrides: Partial<Node>): Node {
  return {
    id: "n1",
    treeId: "t1",
    parentId: null,
    kind: "cluster",
    name: "Node",
    slug: "node",
    description: "",
    position: 0,
    isPublished: true,
    isFeatured: false,
    coverMediaId: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function card(overrides: Partial<Cached<ShowcaseCard>>): Cached<ShowcaseCard> {
  return {
    id: "c1",
    title: "Card",
    subtitle: "",
    description: "",
    mediaId: null,
    linkType: "none",
    linkUrl: "",
    linkTreeId: null,
    linkNodeId: null,
    position: 0,
    isPublished: true,
    createdAt: iso,
    updatedAt: iso,
    ...overrides,
  };
}

function snapshot(partial: Partial<PublicSnapshot>): PublicSnapshot {
  return {
    settings: {} as Cached<SiteSettings>,
    trees: [tree({})],
    nodes: [],
    media: [],
    profiles: {},
    gallery: {},
    cards: [],
    ...partial,
  };
}

describe("publishedTrees", () => {
  it("keeps only published trees, ordered by position then name", () => {
    const trees = [
      tree({ id: "b", name: "Bandhani", slug: "bandhani", position: 2 }),
      tree({ id: "hidden", name: "Hidden", slug: "hidden", isPublished: false, position: 1 }),
      tree({ id: "a", name: "Chanderi", slug: "chanderi", position: 1 }),
      tree({ id: "c", name: "Jamdani", slug: "jamdani", position: 2 }),
    ];
    // position 1 first, then the two position-2 trees alphabetically by name ("Bandhani" < "Jamdani")
    expect(publishedTrees(snapshot({ trees })).map((t) => t.id)).toEqual(["a", "b", "c"]);
  });
});

describe("publicForest / hrefSegments / mediaMap", () => {
  const flat: Node[] = [
    node({ id: "w", slug: "silk" }),
    node({ id: "d", parentId: "w", slug: "banarasi" }),
    node({ id: "sd", parentId: "d", slug: "kashi-brocade", kind: "product" }),
    node({ id: "hidden", parentId: "w", slug: "hidden", isPublished: false }),
    node({ id: "child-of-hidden", parentId: "hidden", slug: "x", isPublished: true, kind: "product" }),
  ];

  it("prunes unpublished subtrees", () => {
    const forest = publicForest(flat);
    // the top-level "silk" node is part of the node path as well
    expect(hrefSegments(forest, "sd")).toEqual(["silk", "banarasi", "kashi-brocade"]);
    expect(hrefSegments(forest, "child-of-hidden")).toEqual([]);
  });

  it("maps media by id", () => {
    const m: Cached<Media> = { id: "m1", filename: "a.jpg", mimeType: "image/webp", width: 10, height: 10, sizeBytes: 1, altText: "", createdAt: iso };
    expect(mediaMap(snapshot({ media: [m] })).get("m1")?.filename).toBe("a.jpg");
  });
});

describe("resolveCardHref", () => {
  const base = snapshot({
    trees: [tree({ id: "t1", slug: "silk" }), tree({ id: "t2", slug: "draft", isPublished: false })],
    nodes: [
      node({ id: "w", treeId: "t1", slug: "banarasi" }),
      node({ id: "p", treeId: "t1", parentId: "w", slug: "kashi-brocade", kind: "product" }),
      node({ id: "hidden", treeId: "t1", slug: "hidden", isPublished: false }),
      node({ id: "hp", treeId: "t1", parentId: "hidden", slug: "child", kind: "product" }),
    ],
  });

  it("returns the URL for url links and null for empty ones", () => {
    expect(resolveCardHref(card({ linkType: "url", linkUrl: " /journal " }), base)).toBe("/journal");
    expect(resolveCardHref(card({ linkType: "url", linkUrl: "" }), base)).toBeNull();
  });

  it("links to a published tree", () => {
    expect(resolveCardHref(card({ linkType: "tree", linkTreeId: "t1" }), base)).toBe("/silk");
  });

  it("degrades to null for unpublished or missing trees", () => {
    expect(resolveCardHref(card({ linkType: "tree", linkTreeId: "t2" }), base)).toBeNull();
    expect(resolveCardHref(card({ linkType: "tree", linkTreeId: "missing" }), base)).toBeNull();
    expect(resolveCardHref(card({ linkType: "tree", linkTreeId: null }), base)).toBeNull();
  });

  it("builds the full nested path for a node link", () => {
    expect(resolveCardHref(card({ linkType: "node", linkTreeId: "t1", linkNodeId: "p" }), base)).toBe("/silk/banarasi/kashi-brocade");
    expect(resolveCardHref(card({ linkType: "node", linkTreeId: "t1", linkNodeId: "w" }), base)).toBe("/silk/banarasi");
  });

  it("returns null when the target node is unpublished, hidden by an ancestor, or belongs to another tree", () => {
    expect(resolveCardHref(card({ linkType: "node", linkTreeId: "t1", linkNodeId: "hidden" }), base)).toBeNull();
    expect(resolveCardHref(card({ linkType: "node", linkTreeId: "t1", linkNodeId: "hp" }), base)).toBeNull();
    expect(resolveCardHref(card({ linkType: "node", linkTreeId: "t2", linkNodeId: "p" }), base)).toBeNull();
    expect(resolveCardHref(card({ linkType: "node", linkTreeId: "t1", linkNodeId: null }), base)).toBeNull();
  });

  it("returns null for linkType none", () => {
    expect(resolveCardHref(card({ linkType: "none", linkTreeId: "t1", linkNodeId: "p" }), base)).toBeNull();
  });
});

describe("listingPageFromSnapshot", () => {
  // A tree with a cluster holding 8 products, a nested cluster, a top-level product, and a
  // hidden cluster whose subtree must never be paged into.
  const products = Array.from({ length: 8 }, (_, i) =>
    node({ id: `p${i}`, treeId: "t1", parentId: "c1", kind: "product", slug: `saree-${i}`, name: `Saree ${i}`, position: i }),
  );
  const base = snapshot({
    trees: [tree({ id: "t1", slug: "silk" }), tree({ id: "t2", slug: "hidden-tree", isPublished: false })],
    nodes: [
      node({ id: "c1", treeId: "t1", slug: "banarasi", name: "Banarasi" }),
      node({ id: "c2", treeId: "t1", parentId: "c1", slug: "bridal", name: "Bridal" }),
      node({ id: "p8", treeId: "t1", parentId: "c2", kind: "product", slug: "bridal-saree", name: "Bridal Saree", position: 0 }),
      ...products,
      node({ id: "top", treeId: "t1", kind: "product", slug: "loose-saree", name: "Loose Saree", position: 1 }),
      node({ id: "hidden", treeId: "t1", slug: "secret", name: "Secret", isPublished: false, position: 2 }),
      node({ id: "hp", treeId: "t1", parentId: "hidden", kind: "product", slug: "secret-saree", name: "Secret Saree" }),
    ],
  });

  it("pages the root children of a published tree", () => {
    const page = listingPageFromSnapshot(base, "silk", [], 0, 10)!;
    // hidden cluster subtree pruned; root has c1, top
    expect(page.total).toBe(2);
    expect(page.items.map((i) => i.slug).sort()).toEqual(["banarasi", "loose-saree"]);
    expect(page.nextOffset).toBeNull();
  });

  it("pages children of a nested cluster in order with a correct next offset", () => {
    const first = listingPageFromSnapshot(base, "silk", ["banarasi"], 0, 6)!;
    expect(first.total).toBe(9); // 8 products + nested "bridal" cluster
    expect(first.items).toHaveLength(6);
    expect(first.nextOffset).toBe(6);

    const second = listingPageFromSnapshot(base, "silk", ["banarasi"], first.nextOffset!, 6)!;
    expect(second.items).toHaveLength(3);
    expect(second.nextOffset).toBeNull();
    expect(new Set([...first.items, ...second.items].map((i) => i.id)).size).toBe(9);
  });

  it("filters by kind so clusters and products can be paged separately", () => {
    const clusters = listingPageFromSnapshot(base, "silk", ["banarasi"], 0, 6, "cluster")!;
    expect(clusters.total).toBe(1);
    expect(clusters.items.map((i) => i.slug)).toEqual(["bridal"]);

    const onlyProducts = listingPageFromSnapshot(base, "silk", ["banarasi"], 0, 6, "product")!;
    expect(onlyProducts.total).toBe(8);
    expect(onlyProducts.nextOffset).toBe(6);
    expect(onlyProducts.items.every((i) => i.kind === "product")).toBe(true);
  });

  it("builds hrefs from the full public path", () => {
    const page = listingPageFromSnapshot(base, "silk", ["banarasi", "bridal"], 0, 6, "product")!;
    expect(page.items.map((i) => i.href)).toEqual(["/silk/banarasi/bridal/bridal-saree"]);
  });

  it("returns null for unknown or unpublished trees, unknown paths, hidden subtrees and product pages", () => {
    expect(listingPageFromSnapshot(base, "nope", [], 0, 6)).toBeNull();
    expect(listingPageFromSnapshot(base, "hidden-tree", [], 0, 6)).toBeNull();
    expect(listingPageFromSnapshot(base, "silk", ["nope"], 0, 6)).toBeNull();
    expect(listingPageFromSnapshot(base, "silk", ["secret"], 0, 6)).toBeNull();
    expect(listingPageFromSnapshot(base, "silk", ["secret", "secret-saree"], 0, 6)).toBeNull();
    // A product has no children to list.
    expect(listingPageFromSnapshot(base, "silk", ["loose-saree"], 0, 6)).toBeNull();
    expect(listingPageFromSnapshot(base, "silk", ["banarasi", "saree-0"], 0, 6)).toBeNull();
  });

  it("returns an empty page past the end rather than null", () => {
    const page = listingPageFromSnapshot(base, "silk", ["banarasi"], 100, 6)!;
    expect(page.items).toEqual([]);
    expect(page.total).toBe(9);
    expect(page.nextOffset).toBeNull();
  });
});
