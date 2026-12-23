import { describe, expect, it } from "vitest";
import {
  changePasswordSchema,
  createUserSchema,
  loginSchema,
  mediaAltSchema,
  nodeInputSchema,
  showcaseCardInputSchema,
  siteSettingsInputSchema,
  treeInputSchema,
} from "@/lib/validation/schemas";

const UUID = "6f1c1e0a-3a59-4a8e-9a4a-0d9f2f9a1b2c";

describe("auth schemas", () => {
  it("normalises email casing and whitespace on login", () => {
    const parsed = loginSchema.parse({ email: "  Owner@Example.COM ", password: "secret" });
    expect(parsed.email).toBe("owner@example.com");
  });

  it("rejects malformed emails", () => {
    expect(loginSchema.safeParse({ email: "not-an-email", password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b", password: "x" }).success).toBe(false);
  });

  it("enforces the password policy and roles on user creation", () => {
    expect(createUserSchema.safeParse({ email: "a@b.co", name: "A", password: "weak", role: "editor" }).success).toBe(false);
    expect(createUserSchema.safeParse({ email: "a@b.co", name: "A", password: "Str0ng-Password!", role: "owner" }).success).toBe(false);
    expect(createUserSchema.safeParse({ email: "a@b.co", name: "A", password: "Str0ng-Password!", role: "editor" }).success).toBe(true);
  });

  it("requires the current password on change", () => {
    expect(changePasswordSchema.safeParse({ currentPassword: "", newPassword: "Str0ng-Password!" }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ currentPassword: "old", newPassword: "Str0ng-Password!" }).success).toBe(true);
  });
});

describe("treeInputSchema", () => {
  it("trims and defaults optional fields", () => {
    const parsed = treeInputSchema.parse({ name: "  Silk  " });
    expect(parsed).toEqual({ name: "Silk", slug: "", description: "", isPublished: true });
  });

  it("rejects empty names and overlong descriptions", () => {
    expect(treeInputSchema.safeParse({ name: "   " }).success).toBe(false);
    expect(treeInputSchema.safeParse({ name: "Ok", description: "x".repeat(2001) }).success).toBe(false);
  });
});

describe("nodeInputSchema", () => {
  const base = { treeId: UUID, kind: "product", name: "Kashi Brocade Saree" };

  it("treats empty optional UUIDs from HTML forms as null", () => {
    const parsed = nodeInputSchema.parse({ ...base, parentId: "", coverMediaId: "" });
    expect(parsed.parentId).toBeNull();
    expect(parsed.coverMediaId).toBeNull();
  });

  it("accepts a valid parent and rejects a malformed UUID", () => {
    expect(nodeInputSchema.parse({ ...base, parentId: UUID }).parentId).toBe(UUID);
    expect(nodeInputSchema.safeParse({ ...base, parentId: "123" }).success).toBe(false);
  });

  it("defaults lists/maps and rejects an unknown kind", () => {
    const parsed = nodeInputSchema.parse(base);
    expect(parsed.specifications).toEqual({});
    expect(parsed.galleryMediaIds).toEqual([]);
    expect(parsed.isPublished).toBe(true);
    expect(nodeInputSchema.safeParse({ ...base, kind: "category" }).success).toBe(false);
  });

  it("caps the gallery at 24 images", () => {
    const ids = Array.from({ length: 25 }, () => UUID);
    expect(nodeInputSchema.safeParse({ ...base, galleryMediaIds: ids }).success).toBe(false);
    expect(nodeInputSchema.safeParse({ ...base, galleryMediaIds: ids.slice(0, 24) }).success).toBe(true);
  });

  it("allows arbitrary specification keys and string values", () => {
    const parsed = nodeInputSchema.parse({ ...base, specifications: { "Fabric": "Pure Katan silk", "Zari": "Tested gold zari" } });
    expect(parsed.specifications).toEqual({ Fabric: "Pure Katan silk", Zari: "Tested gold zari" });
    expect(nodeInputSchema.safeParse({ ...base, specifications: { Care: 5 } }).success).toBe(false);
  });
});

describe("showcaseCardInputSchema", () => {
  const base = { title: "The Banarasi Edit" };

  it("defaults to an unlinked, published card", () => {
    const parsed = showcaseCardInputSchema.parse(base);
    expect(parsed.linkType).toBe("none");
    expect(parsed.isPublished).toBe(true);
    expect(parsed.linkTreeId).toBeNull();
  });

  it("validates URL links", () => {
    expect(showcaseCardInputSchema.safeParse({ ...base, linkType: "url", linkUrl: "/silk" }).success).toBe(true);
    expect(showcaseCardInputSchema.safeParse({ ...base, linkType: "url", linkUrl: "https://example.com/a" }).success).toBe(true);
    expect(showcaseCardInputSchema.safeParse({ ...base, linkType: "url", linkUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(showcaseCardInputSchema.safeParse({ ...base, linkType: "url", linkUrl: "//evil.example" }).success).toBe(false);
  });

  it("requires a target for tree and node links", () => {
    expect(showcaseCardInputSchema.safeParse({ ...base, linkType: "tree", linkTreeId: "" }).success).toBe(false);
    expect(showcaseCardInputSchema.safeParse({ ...base, linkType: "tree", linkTreeId: UUID }).success).toBe(true);
    expect(showcaseCardInputSchema.safeParse({ ...base, linkType: "node", linkNodeId: "" }).success).toBe(false);
    expect(showcaseCardInputSchema.safeParse({ ...base, linkType: "node", linkNodeId: UUID }).success).toBe(true);
  });
});

describe("siteSettingsInputSchema", () => {
  const base = { brandName: "Sri Gurukripa", heroTitle: "Six yards, a hundred years of craft." };

  it("fills sensible defaults for an otherwise empty payload", () => {
    const parsed = siteSettingsInputSchema.parse(base);
    expect(parsed.storyPoints).toEqual([]);
    expect(parsed.heroMediaId).toBeNull();
    expect(parsed.storyMediaId).toBeNull();
  });

  it("validates contact and CTA links", () => {
    expect(siteSettingsInputSchema.safeParse({ ...base, contactEmail: "nope" }).success).toBe(false);
    expect(siteSettingsInputSchema.safeParse({ ...base, contactEmail: "" }).success).toBe(true);
    expect(siteSettingsInputSchema.safeParse({ ...base, heroPrimaryHref: "/silk" }).success).toBe(true);
    expect(siteSettingsInputSchema.safeParse({ ...base, heroPrimaryHref: "#story" }).success).toBe(true);
    expect(siteSettingsInputSchema.safeParse({ ...base, heroPrimaryHref: "mailto:a@b.co" }).success).toBe(true);
    expect(siteSettingsInputSchema.safeParse({ ...base, heroPrimaryHref: "javascript:alert(1)" }).success).toBe(false);
    expect(siteSettingsInputSchema.safeParse({ ...base, instagramUrl: "//evil.example" }).success).toBe(false);
  });

  it("caps story points at eight non-empty lines", () => {
    expect(siteSettingsInputSchema.safeParse({ ...base, storyPoints: Array.from({ length: 8 }, (_, i) => `Point ${i}`) }).success).toBe(true);
    expect(siteSettingsInputSchema.safeParse({ ...base, storyPoints: Array.from({ length: 9 }, (_, i) => `Point ${i}`) }).success).toBe(false);
    expect(siteSettingsInputSchema.safeParse({ ...base, storyPoints: [""] }).success).toBe(false);
  });
});

describe("mediaAltSchema", () => {
  it("trims alt text and defaults to empty", () => {
    expect(mediaAltSchema.parse({ altText: "  A Banarasi saree  " }).altText).toBe("A Banarasi saree");
    expect(mediaAltSchema.parse({}).altText).toBe("");
  });

  it("rejects alt text longer than 300 characters", () => {
    expect(mediaAltSchema.safeParse({ altText: "x".repeat(301) }).success).toBe(false);
  });
});
