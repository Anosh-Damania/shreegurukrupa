import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  index,
  integer,
  json,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

/** Raw binary column, used for processed image variants. */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

/* -------------------------------------------------------------------------- */
/*  Enums                                                                      */
/* -------------------------------------------------------------------------- */

export const userRoleEnum = pgEnum("user_role", ["admin", "editor"]);
export const nodeKindEnum = pgEnum("node_kind", ["cluster", "product"]);
export const cardLinkTypeEnum = pgEnum("card_link_type", ["none", "url", "tree", "node"]);

/* -------------------------------------------------------------------------- */
/*  Auth                                                                       */
/* -------------------------------------------------------------------------- */

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: userRoleEnum("role").notNull().default("editor"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 hex digest of the raw session token. The raw token only lives in the cookie. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

/* -------------------------------------------------------------------------- */
/*  Media                                                                      */
/* -------------------------------------------------------------------------- */

export const media = pgTable("media", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Original upload file name, kept for operators. */
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull().default("image/webp"),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  sizeBytes: integer("size_bytes").notNull().default(0),
  altText: text("alt_text").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Pre-resized renditions of an uploaded image. Storing them in Postgres keeps the whole
 * state of the application inside the single database backup, so there is no second
 * storage service (S3, volume, CDN) to pay for or to lose.
 */
export const mediaVariants = pgTable(
  "media_variants",
  {
    mediaId: uuid("media_id")
      .notNull()
      .references(() => media.id, { onDelete: "cascade" }),
    /** Rendered width in pixels. */
    width: integer("width").notNull(),
    /** `webp` or `avif` (only formats that sharp actually produced). */
    format: text("format").notNull().default("webp"),
    bytes: bytea("bytes").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.mediaId, t.width, t.format] })],
);

/* -------------------------------------------------------------------------- */
/*  Catalogue tree                                                             */
/* -------------------------------------------------------------------------- */

/**
 * A tree is an independent catalogue hierarchy. The store owner can configure as many
 * trees as they like (e.g. "Silk", "Handloom", "Bridal"); every published tree is
 * browsable from the website navigation.
 */
export const trees = pgTable("trees", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description").notNull().default(""),
  isPublished: boolean("is_published").notNull().default(true),
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Every node in a tree. A node is either:
 *  - `cluster`: a non-leaf node, a grouping of products which may contain clusters and/or products
 *  - `product`: a leaf node, the actual item shown on a detail page
 *
 * `parentId === null` means the node sits directly under the tree root.
 */
export const nodes = pgTable(
  "nodes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    treeId: uuid("tree_id")
      .notNull()
      .references(() => trees.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id").references((): AnyPgColumn => nodes.id, { onDelete: "cascade" }),
    kind: nodeKindEnum("kind").notNull(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description").notNull().default(""),
    position: integer("position").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(true),
    isFeatured: boolean("is_featured").notNull().default(false),
    coverMediaId: uuid("cover_media_id").references(() => media.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Sibling slugs must be unique. Root-level children have a NULL parent, and a plain
    // UNIQUE(parent_id, slug) would let duplicates slip through because NULL != NULL, so
    // uniqueness is enforced with two partial indexes instead.
    uniqueIndex("nodes_parent_slug_uq")
      .on(t.parentId, t.slug)
      .where(sql`${t.parentId} is not null`),
    uniqueIndex("nodes_root_slug_uq")
      .on(t.treeId, t.slug)
      .where(sql`${t.parentId} is null`),
    index("nodes_tree_parent_position_idx").on(t.treeId, t.parentId, t.position),
    index("nodes_parent_id_idx").on(t.parentId),
    index("nodes_cover_media_idx").on(t.coverMediaId),
  ],
);

/**
 * Extra data that only products carry. Kept out of `nodes` because clusters do not need
 * it and because the specification map is open ended.
 */
export const productProfiles = pgTable("product_profiles", {
  nodeId: uuid("node_id")
    .primaryKey()
    .references(() => nodes.id, { onDelete: "cascade" }),
  sku: text("sku").notNull().default(""),
  /** Free-text price label shown on the showcase site (optional, never used for checkout). */
  priceDisplay: text("price_display").notNull().default(""),
  /**
   * Open ended key/value specification map, e.g. { "Material": "100% silk", "Fit": "Relaxed" }.
   * Stored as `json` (not `jsonb`) so the order authored in the CMS is preserved.
   */
  specifications: json("specifications").$type<Record<string, string>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Ordered gallery images for a node (primarily products). */
export const nodeMedia = pgTable(
  "node_media",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nodeId: uuid("node_id")
      .notNull()
      .references(() => nodes.id, { onDelete: "cascade" }),
    mediaId: uuid("media_id")
      .notNull()
      .references(() => media.id, { onDelete: "restrict" }),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("node_media_node_media_uq").on(t.nodeId, t.mediaId),
    index("node_media_node_position_idx").on(t.nodeId, t.position),
    index("node_media_media_idx").on(t.mediaId),
  ],
);

/**
 * When a node is renamed or moved, old public URLs keep working through a 308 redirect
 * recorded here. Keys are tree-relative paths (e.g. `silk/banarasi/kashi-brocade`).
 */
export const nodeRedirects = pgTable(
  "node_redirects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    treeId: uuid("tree_id")
      .notNull()
      .references(() => trees.id, { onDelete: "cascade" }),
    oldPath: text("old_path").notNull(),
    nodeId: uuid("node_id")
      .notNull()
      .references(() => nodes.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("node_redirects_tree_old_path_uq").on(t.treeId, t.oldPath),
    index("node_redirects_node_idx").on(t.nodeId),
  ],
);

/* -------------------------------------------------------------------------- */
/*  Home page content                                                          */
/* -------------------------------------------------------------------------- */

export const showcaseCards = pgTable(
  "showcase_cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    subtitle: text("subtitle").notNull().default(""),
    description: text("description").notNull().default(""),
    mediaId: uuid("media_id").references(() => media.id, { onDelete: "set null" }),
    linkType: cardLinkTypeEnum("link_type").notNull().default("none"),
    linkUrl: text("link_url").notNull().default(""),
    linkTreeId: uuid("link_tree_id").references(() => trees.id, { onDelete: "set null" }),
    linkNodeId: uuid("link_node_id").references(() => nodes.id, { onDelete: "set null" }),
    position: integer("position").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("showcase_cards_position_idx").on(t.position),
    index("showcase_cards_media_idx").on(t.mediaId),
  ],
);

/**
 * Singleton row (id = 1) holding brand, hero, story, contact and SEO content.
 */
export const siteSettings = pgTable("site_settings", {
  id: integer("id").primaryKey().default(1),
  brandName: text("brand_name").notNull().default("Sri Gurukripa"),
  tagline: text("tagline").notNull().default(""),
  announcement: text("announcement").notNull().default(""),
  heroEyebrow: text("hero_eyebrow").notNull().default(""),
  heroTitle: text("hero_title").notNull().default(""),
  heroSubtitle: text("hero_subtitle").notNull().default(""),
  heroMediaId: uuid("hero_media_id").references(() => media.id, { onDelete: "set null" }),
  heroPrimaryLabel: text("hero_primary_label").notNull().default(""),
  heroPrimaryHref: text("hero_primary_href").notNull().default(""),
  heroSecondaryLabel: text("hero_secondary_label").notNull().default(""),
  heroSecondaryHref: text("hero_secondary_href").notNull().default(""),
  storyEyebrow: text("story_eyebrow").notNull().default(""),
  storyTitle: text("story_title").notNull().default(""),
  storyBody: text("story_body").notNull().default(""),
  storyMediaId: uuid("story_media_id").references(() => media.id, { onDelete: "set null" }),
  storyPoints: json("story_points").$type<string[]>().notNull().default([]),
  contactEmail: text("contact_email").notNull().default(""),
  contactPhone: text("contact_phone").notNull().default(""),
  address: text("address").notNull().default(""),
  instagramUrl: text("instagram_url").notNull().default(""),
  facebookUrl: text("facebook_url").notNull().default(""),
  footerNote: text("footer_note").notNull().default(""),
  seoTitle: text("seo_title").notNull().default(""),
  seoDescription: text("seo_description").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* -------------------------------------------------------------------------- */
/*  Inferred types                                                             */
/* -------------------------------------------------------------------------- */

export type User = typeof users.$inferSelect;
export type Media = typeof media.$inferSelect;
export type Tree = typeof trees.$inferSelect;
export type Node = typeof nodes.$inferSelect;
export type ProductProfile = typeof productProfiles.$inferSelect;
export type NodeMedia = typeof nodeMedia.$inferSelect;
export type NodeRedirect = typeof nodeRedirects.$inferSelect;
export type MediaVariant = typeof mediaVariants.$inferSelect;
export type ShowcaseCard = typeof showcaseCards.$inferSelect;
export type SiteSettings = typeof siteSettings.$inferSelect;
export type NodeKind = (typeof nodeKindEnum.enumValues)[number];
export type CardLinkType = (typeof cardLinkTypeEnum.enumValues)[number];
export type UserRole = (typeof userRoleEnum.enumValues)[number];
