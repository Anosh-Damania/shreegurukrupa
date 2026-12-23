import { describe, expect, it } from "vitest";
import {
  ancestorsOf,
  buildTree,
  collectProducts,
  collectSubtreeIds,
  compareSiblings,
  computePathFromFlat,
  findNode,
  flattenTree,
  isDescendant,
  isEffectivelyPublished,
  pathSegments,
  pruneUnpublished,
  resolvePath,
  searchTree,
  subtreeStats,
  treeHeight,
  type TreeNode,
} from "@/lib/domain/tree";

function node(id: string, parentId: string | null, overrides: Partial<TreeNode> = {}): TreeNode {
  return {
    id,
    treeId: "tree-1",
    parentId,
    kind: "cluster",
    name: id.toUpperCase(),
    slug: id,
    description: "",
    position: 0,
    isPublished: true,
    isFeatured: false,
    coverMediaId: null,
    ...overrides,
  };
}

/**
 *   women (cluster)
 *     dresses (cluster)
 *       day-dresses (cluster)
 *         slip-dress (product, featured)
 *       evening (cluster)
 *         gown (product)
 *     outerwear (cluster)
 *       coat (product)
 *   sale (cluster, unpublished)
 *     bargain (product)
 */
const flat: TreeNode[] = [
  node("women", null, { name: "Women", position: 0 }),
  node("dresses", "women", { name: "Dresses", position: 0 }),
  node("day-dresses", "dresses", { name: "Day Dresses", position: 0 }),
  node("slip-dress", "day-dresses", { kind: "product", name: "Silk Slip Dress", isFeatured: true, position: 0 }),
  node("evening", "dresses", { name: "Evening", position: 1 }),
  node("gown", "evening", { kind: "product", name: "Column Gown", position: 0 }),
  node("outerwear", "women", { name: "Outerwear", position: 1 }),
  node("coat", "outerwear", { kind: "product", name: "Wool Coat", position: 0 }),
  node("sale", null, { name: "Sale", position: 1, isPublished: false }),
  node("bargain", "sale", { kind: "product", name: "Bargain", position: 0 }),
];

describe("compareSiblings / buildTree", () => {
  it("orders siblings by position, then name, then id", () => {
    expect(compareSiblings({ position: 0, name: "b", id: "z" }, { position: 1, name: "a", id: "a" })).toBeLessThan(0);
    expect(compareSiblings({ position: 0, name: "a", id: "z" }, { position: 0, name: "b", id: "a" })).toBeLessThan(0);
    expect(compareSiblings({ position: 0, name: "a", id: "a" }, { position: 0, name: "a", id: "b" })).toBeLessThan(0);
  });

  it("builds a forest with roots and assigns 1-based depth", () => {
    const forest = buildTree(flat);
    expect(forest.map((n) => n.id)).toEqual(["women", "sale"]);
    const women = forest[0]!;
    expect(women.depth).toBe(1);
    expect(women.children.map((c) => c.id)).toEqual(["dresses", "outerwear"]);
    const slip = findNode(forest, "slip-dress")!;
    expect(slip.depth).toBe(4);
  });

  it("does not mutate the input array", () => {
    const copy = flat.map((n) => ({ ...n }));
    buildTree(flat);
    expect(flat.map((n) => ({ ...n }))).toEqual(copy);
  });

  it("promotes orphans to roots when their parent is not in the list", () => {
    const forest = buildTree([node("a", null), node("b", "missing")]);
    expect(forest.map((n) => n.id).sort()).toEqual(["a", "b"]);
  });

  it("survives cyclic parent links without infinite recursion", () => {
    // a -> b -> a (corrupt data): both are dropped rather than looped forever.
    const forest = buildTree([node("a", "b"), node("b", "a"), node("c", null)]);
    expect(flattenTree(forest).map((n) => n.id)).toEqual(["c"]);
  });

  it("flattens depth-first", () => {
    expect(flattenTree(buildTree(flat)).map((n) => n.id)).toEqual([
      "women",
      "dresses",
      "day-dresses",
      "slip-dress",
      "evening",
      "gown",
      "outerwear",
      "coat",
      "sale",
      "bargain",
    ]);
  });
});

describe("path helpers", () => {
  it("computes a node's path from a flat list", () => {
    expect(computePathFromFlat(flat, "slip-dress")).toEqual(["women", "dresses", "day-dresses", "slip-dress"]);
    expect(computePathFromFlat(flat, "coat")).toEqual(["women", "outerwear", "coat"]);
    expect(computePathFromFlat(flat, "nope")).toBeNull();
  });

  it("returns null for a cycle in parent links", () => {
    const cyclic = [node("a", "b"), node("b", "a")];
    expect(computePathFromFlat(cyclic, "a")).toBeNull();
  });

  it("computes paths from the built forest", () => {
    const forest = buildTree(flat);
    expect(pathSegments(forest, "gown")).toEqual(["women", "dresses", "evening", "gown"]);
    expect(pathSegments(forest, "missing")).toEqual([]);
  });

  it("lists ancestors from top-level parent down to the immediate parent", () => {
    const forest = buildTree(flat);
    expect(ancestorsOf(forest, "slip-dress").map((a) => a.id)).toEqual(["women", "dresses", "day-dresses"]);
    expect(ancestorsOf(forest, "women")).toEqual([]);
    expect(ancestorsOf(forest, "missing")).toEqual([]);
  });

  it("collects subtree ids for a leaf and for a branch", () => {
    expect(collectSubtreeIds(flat, "coat")).toEqual(["coat"]);
    expect(new Set(collectSubtreeIds(flat, "dresses"))).toEqual(new Set(["dresses", "day-dresses", "slip-dress", "evening", "gown"]));
  });

  it("detects descendants", () => {
    const forest = buildTree(flat);
    expect(isDescendant(forest, "women", "slip-dress")).toBe(true);
    expect(isDescendant(forest, "women", "women")).toBe(false);
    expect(isDescendant(forest, "dresses", "coat")).toBe(false);
    expect(isDescendant(forest, "missing", "coat")).toBe(false);
  });
});

describe("resolvePath", () => {
  it("resolves a deeply nested path and returns the subtree", () => {
    const hit = resolvePath(flat, ["women", "dresses", "day-dresses", "slip-dress"]);
    expect(hit?.node.id).toBe("slip-dress");
    expect(hit?.subtree.map((n) => n.id)).toEqual(["slip-dress"]);
  });

  it("returns the whole branch as subtree for a cluster", () => {
    const hit = resolvePath(flat, ["women", "dresses"]);
    expect(hit?.node.id).toBe("dresses");
    expect(new Set(hit?.subtree.map((n) => n.id))).toEqual(new Set(["dresses", "day-dresses", "slip-dress", "evening", "gown"]));
  });

  it("is case-sensitive and rejects unknown or partial paths", () => {
    expect(resolvePath(flat, ["Women"])).toBeNull();
    expect(resolvePath(flat, ["women", "nope"])).toBeNull();
    expect(resolvePath(flat, ["dresses"])).toBeNull();
    expect(resolvePath(flat, [])).toBeNull();
  });

  it("does not resolve a product as having children", () => {
    expect(resolvePath(flat, ["women", "dresses", "day-dresses", "slip-dress", "extra"])).toBeNull();
  });
});

describe("visibility and counts", () => {
  it("prunes unpublished nodes together with their descendants", () => {
    const forest = pruneUnpublished(buildTree(flat));
    expect(forest.map((n) => n.id)).toEqual(["women"]);
    expect(findNode(forest, "bargain")).toBeNull();
  });

  it("does not mutate the original forest when pruning", () => {
    const forest = buildTree(flat);
    pruneUnpublished(forest);
    expect(findNode(forest, "bargain")).not.toBeNull();
  });

  it("treats a node under an unpublished ancestor as not effectively published", () => {
    const forest = buildTree(flat);
    expect(isEffectivelyPublished(forest, "bargain")).toBe(false);
    expect(isEffectivelyPublished(forest, "women")).toBe(true);
    expect(isEffectivelyPublished(forest, "missing")).toBe(false);
  });

  it("collects products under a cluster, descending nested clusters", () => {
    const forest = buildTree(flat);
    expect(collectProducts(findNode(forest, "women")!).map((p) => p.id)).toEqual(["slip-dress", "gown", "coat"]);
    expect(collectProducts(findNode(forest, "dresses")!).map((p) => p.id)).toEqual(["slip-dress", "gown"]);
  });

  it("computes subtree stats and tree height", () => {
    const forest = buildTree(flat);
    expect(subtreeStats(findNode(forest, "dresses")!)).toEqual({ clusters: 2, products: 2, depth: 3 });
    expect(treeHeight(forest)).toBe(4);
    expect(treeHeight([])).toBe(0);
  });

  it("searches the tree by name or slug", () => {
    const forest = buildTree(flat);
    expect(searchTree(forest, "dress").map((n) => n.id)).toEqual(["dresses", "day-dresses", "slip-dress"]);
    expect(searchTree(forest, "").length).toBe(flat.length);
    expect(searchTree(forest, "zzz")).toEqual([]);
  });
});
