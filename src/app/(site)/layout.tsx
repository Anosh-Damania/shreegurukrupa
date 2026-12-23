import { SiteFooter } from "@/components/public/site-footer";
import { SiteHeader } from "@/components/public/site-header";
import { getHomeData, getNavigation } from "@/lib/services/catalog-service";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [{ settings }, trees] = await Promise.all([getHomeData(), getNavigation()]);

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:bg-ink focus:px-5 focus:py-2.5 focus:text-sm focus:text-paper"
      >
        Skip to content
      </a>
      <SiteHeader brandName={settings.brandName} announcement={settings.announcement} trees={trees} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter settings={settings} trees={trees} />
    </div>
  );
}
