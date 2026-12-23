import { getSettingsOrDefault } from "@/lib/services/settings-service";
import { PageHeader } from "@/components/admin/ui";
import { SettingsForm } from "@/components/admin/settings-form";
import { getMediaOptions } from "@/app/admin/(protected)/admin-data";

export const metadata = { title: "Site settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [settings, mediaOptions] = await Promise.all([getSettingsOrDefault(), getMediaOptions()]);

  return (
    <div>
      <PageHeader
        title="Site settings"
        description="Brand, home page hero, story section, contact details and search metadata. Everything here appears on the public website."
      />
      <SettingsForm
        mediaOptions={mediaOptions}
        values={{
          brandName: settings.brandName,
          tagline: settings.tagline,
          announcement: settings.announcement,
          heroEyebrow: settings.heroEyebrow,
          heroTitle: settings.heroTitle,
          heroSubtitle: settings.heroSubtitle,
          heroMediaId: settings.heroMediaId,
          heroPrimaryLabel: settings.heroPrimaryLabel,
          heroPrimaryHref: settings.heroPrimaryHref,
          heroSecondaryLabel: settings.heroSecondaryLabel,
          heroSecondaryHref: settings.heroSecondaryHref,
          storyEyebrow: settings.storyEyebrow,
          storyTitle: settings.storyTitle,
          storyBody: settings.storyBody,
          storyMediaId: settings.storyMediaId,
          storyPoints: Array.isArray(settings.storyPoints) ? settings.storyPoints : [],
          contactEmail: settings.contactEmail,
          contactPhone: settings.contactPhone,
          address: settings.address,
          instagramUrl: settings.instagramUrl,
          facebookUrl: settings.facebookUrl,
          footerNote: settings.footerNote,
          seoTitle: settings.seoTitle,
          seoDescription: settings.seoDescription,
        }}
      />
    </div>
  );
}
