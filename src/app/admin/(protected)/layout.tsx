import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/auth/guard";

/**
 * Every CMS screen except `/admin/login` lives in this route group and requires a
 * signed-in user. The redirect happens before any page data is loaded.
 *
 * The attempted path is passed as `?next=` so signing in returns the user to where they
 * were headed. The path comes from the router (set by middleware below) rather than the
 * `x-*` request headers, which a client could spoof to construct an open redirect.
 */
export default async function ProtectedAdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) {
    const requested = (await headers()).get("x-admin-path");
    const next = requested && /^\/admin(\/|$|\?)/.test(requested) && !requested.startsWith("//") ? requested : null;
    // `next` is our own server-derived path; the login page re-validates it before redirecting.
    redirect(next && next !== "/admin" ? `/admin/login?next=${encodeURIComponent(next)}` : "/admin/login");
  }
  return <>{children}</>;
}
