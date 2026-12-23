import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getHomeData } from "@/lib/services/catalog-service";

export const viewport: Viewport = {
  themeColor: "#faf7f2",
  width: "device-width",
  initialScale: 1,
  colorScheme: "light",
};

export async function generateMetadata(): Promise<Metadata> {
  let brandName = "Sri Gurukripa";
  let title = "Sri Gurukripa — Handwoven sarees showcase";
  let description = "A handwoven saree showcase: explore Banarasi, Kanchipuram, Chanderi, Jamdani and Bandhani collections.";
  try {
    const { settings } = await getHomeData();
    brandName = settings.brandName;
    title = settings.seoTitle || `${brandName} — Handwoven sarees showcase`;
    description = settings.seoDescription || settings.tagline || description;
  } catch {
    // Metadata still renders if the database is unreachable during a build.
  }
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
    title: { default: title, template: `%s · ${brandName}` },
    description,
    openGraph: { title, description, type: "website", siteName: brandName },
    twitter: { card: "summary_large_image", title, description },
    robots: { index: true, follow: true },
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // `data-scroll-behavior="smooth"` pairs with `scroll-behavior: smooth` in globals.css so
    // Next.js can temporarily disable smooth scrolling during route transitions (Next 16).
    <html lang="en" data-scroll-behavior="smooth" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-paper text-ink">{children}</body>
    </html>
  );
}
