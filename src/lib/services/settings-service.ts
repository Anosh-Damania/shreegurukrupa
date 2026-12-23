import { getDb } from "@/lib/db";
import { siteSettings, type SiteSettings } from "@/lib/db/schema";
import { getSettings } from "@/lib/repositories/content";
import type { SiteSettingsInput } from "@/lib/validation/schemas";
import { revalidatePublic } from "@/lib/cache";

export function defaultSettings(): SiteSettings {
  return {
    id: 1,
    brandName: "Sri Gurukripa",
    tagline: "",
    announcement: "",
    heroEyebrow: "",
    heroTitle: "",
    heroSubtitle: "",
    heroMediaId: null,
    heroPrimaryLabel: "",
    heroPrimaryHref: "",
    heroSecondaryLabel: "",
    heroSecondaryHref: "",
    storyEyebrow: "",
    storyTitle: "",
    storyBody: "",
    storyMediaId: null,
    storyPoints: [],
    contactEmail: "",
    contactPhone: "",
    address: "",
    instagramUrl: "",
    facebookUrl: "",
    footerNote: "",
    seoTitle: "",
    seoDescription: "",
    updatedAt: new Date(0),
  };
}

export async function getSettingsOrDefault(): Promise<SiteSettings> {
  const row = await getSettings(getDb());
  return row ?? defaultSettings();
}

export async function saveSettings(input: SiteSettingsInput): Promise<SiteSettings> {
  const db = getDb();
  const values = {
    id: 1,
    brandName: input.brandName,
    tagline: input.tagline ?? "",
    announcement: input.announcement ?? "",
    heroEyebrow: input.heroEyebrow ?? "",
    heroTitle: input.heroTitle,
    heroSubtitle: input.heroSubtitle ?? "",
    heroMediaId: input.heroMediaId ?? null,
    heroPrimaryLabel: input.heroPrimaryLabel ?? "",
    heroPrimaryHref: input.heroPrimaryHref ?? "",
    heroSecondaryLabel: input.heroSecondaryLabel ?? "",
    heroSecondaryHref: input.heroSecondaryHref ?? "",
    storyEyebrow: input.storyEyebrow ?? "",
    storyTitle: input.storyTitle ?? "",
    storyBody: input.storyBody ?? "",
    storyMediaId: input.storyMediaId ?? null,
    storyPoints: input.storyPoints ?? [],
    contactEmail: input.contactEmail ?? "",
    contactPhone: input.contactPhone ?? "",
    address: input.address ?? "",
    instagramUrl: input.instagramUrl ?? "",
    facebookUrl: input.facebookUrl ?? "",
    footerNote: input.footerNote ?? "",
    seoTitle: input.seoTitle ?? "",
    seoDescription: input.seoDescription ?? "",
    updatedAt: new Date(),
  };
  const [saved] = await db
    .insert(siteSettings)
    .values(values)
    .onConflictDoUpdate({ target: siteSettings.id, set: values })
    .returning();
  revalidatePublic();
  return saved!;
}
