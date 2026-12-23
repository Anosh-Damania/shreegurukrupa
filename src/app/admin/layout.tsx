import type { Metadata, Viewport } from "next";
import { getCurrentUser } from "@/lib/auth/guard";
import { AdminShell } from "@/components/admin/admin-shell";

export const metadata: Metadata = {
  title: { default: "CMS", template: "%s · Sri Gurukripa CMS" },
  description: "Content management for the showcase site.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#1d1a17",
  width: "device-width",
  initialScale: 1,
};

/**
 * Admin root layout. The login page also lives under `/admin` and renders without the
 * shell; every other admin page is protected by `requireUser()` in its own layout/page.
 */
export default async function AdminRootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) return <>{children}</>;
  return <AdminShell user={user}>{children}</AdminShell>;
}
