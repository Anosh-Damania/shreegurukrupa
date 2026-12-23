import { z } from "zod";

/* -------------------------------------------------------------------------- */
/*  Shared primitives                                                          */
/* -------------------------------------------------------------------------- */

const uuid = z.string().uuid();
/**
 * Empty string (or an omitted/null field) means "no value" for optional foreign
 * keys coming from HTML forms; reads back as `null`.
 */
const optionalUuid = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v) => {
    if (typeof v !== "string") return null;
    const t = v.trim();
    return t === "" ? null : t;
  })
  .pipe(uuid.nullable());

const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email address");

/* -------------------------------------------------------------------------- */
/*  Auth                                                                       */
/* -------------------------------------------------------------------------- */

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(200),
});

/** Same rules as `validatePasswordStrength` in auth/password.ts. */
export const newPasswordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters long")
  .max(200, "Password must be at most 200 characters long")
  .refine(
    (p) => [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(p)).length >= 3,
    "Password must contain at least three of: lowercase, uppercase, digits, symbols",
  );

export const createUserSchema = z.object({
  email: emailSchema,
  name: trimmed(1, 120),
  password: newPasswordSchema,
  role: z.enum(["admin", "editor"]),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: newPasswordSchema,
});

/* -------------------------------------------------------------------------- */
/*  Trees                                                                      */
/* -------------------------------------------------------------------------- */

export const treeInputSchema = z.object({
  name: trimmed(1, 80),
  slug: z
    .string()
    .trim()
    .max(80)
    .optional()
    .default(""),
  description: z.string().trim().max(2000).optional().default(""),
  isPublished: z.boolean().optional().default(true),
});

export const reorderSchema = z.object({
  parentId: z.string().uuid().nullable(),
  orderedIds: z.array(z.string().uuid()).min(1).max(500),
});

/* -------------------------------------------------------------------------- */
/*  Nodes                                                                      */
/* -------------------------------------------------------------------------- */

export const nodeInputSchema = z.object({
  treeId: uuid,
  parentId: optionalUuid,
  kind: z.enum(["cluster", "product"]),
  name: trimmed(1, 120),
  slug: z
    .string()
    .trim()
    .max(80)
    .optional()
    .default(""),
  description: z.string().trim().max(5000).optional().default(""),
  isPublished: z.boolean().optional().default(true),
  isFeatured: z.boolean().optional().default(false),
  coverMediaId: optionalUuid,
  // Product-only fields. Ignored for clusters by the service layer.
  sku: z.string().trim().max(80).optional().default(""),
  priceDisplay: z.string().trim().max(60).optional().default(""),
  specifications: z.record(z.string(), z.string()).optional().default({}),
  galleryMediaIds: z.array(uuid).max(24).optional().default([]),
});

export const moveNodeSchema = z.object({
  nodeId: uuid,
  newParentId: optionalUuid,
  position: z.number().int().min(0).max(100000).optional(),
});

/* -------------------------------------------------------------------------- */
/*  Showcase cards                                                             */
/* -------------------------------------------------------------------------- */

export const showcaseCardInputSchema = z
  .object({
    title: trimmed(1, 120),
    subtitle: z.string().trim().max(160).optional().default(""),
    description: z.string().trim().max(1000).optional().default(""),
    mediaId: optionalUuid,
    linkType: z.enum(["none", "url", "tree", "node"]).optional().default("none"),
    linkUrl: z.string().trim().max(500).optional().default(""),
    linkTreeId: optionalUuid,
    linkNodeId: optionalUuid,
    isPublished: z.boolean().optional().default(true),
  })
  .superRefine((val, ctx) => {
    if (val.linkType === "url" && val.linkUrl && !/^(https?:\/\/|\/)/i.test(val.linkUrl)) {
      ctx.addIssue({
        code: "custom",
        path: ["linkUrl"],
        message: "Link URL must start with http(s):// or be a site-relative path starting with /",
      });
    }
    if (val.linkType === "url" && val.linkUrl.startsWith("//")) {
      ctx.addIssue({ code: "custom", path: ["linkUrl"], message: "Protocol-relative URLs are not allowed" });
    }
    if (val.linkType === "tree" && !val.linkTreeId) {
      ctx.addIssue({ code: "custom", path: ["linkTreeId"], message: "Choose a tree to link to" });
    }
    if (val.linkType === "node" && !val.linkNodeId) {
      ctx.addIssue({ code: "custom", path: ["linkNodeId"], message: "Choose a page to link to" });
    }
  });

/* -------------------------------------------------------------------------- */
/*  Site settings                                                              */
/* -------------------------------------------------------------------------- */

const optionalHref = z
  .string()
  .trim()
  .max(500)
  .default("")
  .refine(
    (v) => v === "" || (/^(https?:\/\/|\/|#|mailto:|tel:)/i.test(v) && !v.startsWith("//")),
    "Links must start with http(s)://, /, #, mailto: or tel:",
  );

export const siteSettingsInputSchema = z.object({
  brandName: trimmed(1, 60),
  tagline: z.string().trim().max(160).optional().default(""),
  announcement: z.string().trim().max(200).optional().default(""),
  heroEyebrow: z.string().trim().max(80).optional().default(""),
  heroTitle: trimmed(1, 120),
  heroSubtitle: z.string().trim().max(400).optional().default(""),
  heroMediaId: optionalUuid,
  heroPrimaryLabel: z.string().trim().max(40).optional().default(""),
  heroPrimaryHref: optionalHref,
  heroSecondaryLabel: z.string().trim().max(40).optional().default(""),
  heroSecondaryHref: optionalHref,
  storyEyebrow: z.string().trim().max(80).optional().default(""),
  storyTitle: z.string().trim().max(160).optional().default(""),
  storyBody: z.string().trim().max(4000).optional().default(""),
  storyMediaId: optionalUuid,
  storyPoints: z.array(z.string().trim().min(1).max(200)).max(8).optional().default([]),
  contactEmail: z
    .string()
    .trim()
    .max(254)
    .optional()
    .default("")
    .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email address"),
  contactPhone: z.string().trim().max(60).optional().default(""),
  address: z.string().trim().max(400).optional().default(""),
  instagramUrl: optionalHref,
  facebookUrl: optionalHref,
  footerNote: z.string().trim().max(400).optional().default(""),
  seoTitle: z.string().trim().max(70).optional().default(""),
  seoDescription: z.string().trim().max(180).optional().default(""),
});

/* -------------------------------------------------------------------------- */
/*  Media                                                                      */
/* -------------------------------------------------------------------------- */

export const mediaAltSchema = z.object({
  altText: z.string().trim().max(300).optional().default(""),
});

export type TreeInput = z.infer<typeof treeInputSchema>;
export type NodeInput = z.infer<typeof nodeInputSchema>;
export type ShowcaseCardInput = z.infer<typeof showcaseCardInputSchema>;
export type SiteSettingsInput = z.infer<typeof siteSettingsInputSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
