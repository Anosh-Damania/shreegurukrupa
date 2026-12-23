import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/guard";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getCurrentUser();
  const { next } = await searchParams;
  if (user) redirect(next && next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin");

  return (
    <div className="flex min-h-screen items-center justify-center bg-ink px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="text-center">
          <Link href="/" className="font-display text-3xl text-paper">
            Sri Gurukripa
          </Link>
          <p className="mt-1.5 text-[11px] font-semibold tracking-[0.22em] text-paper/50 uppercase">Saree studio</p>
        </div>
        <div className="mt-8 rounded-xl bg-paper p-6 shadow-lift sm:p-8">
          <h1 className="font-display text-2xl text-ink">Welcome back</h1>
          <p className="mt-1.5 text-sm text-ink-muted">Sign in to manage the showcase.</p>
          <LoginForm next={next} />
        </div>
        <p className="mt-6 text-center text-xs text-paper/40">
          <Link href="/" className="hover:text-paper/70">
            ← Back to the website
          </Link>
        </p>
      </div>
    </div>
  );
}
