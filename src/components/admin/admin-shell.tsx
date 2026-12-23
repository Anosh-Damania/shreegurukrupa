"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  ExternalLink,
  FolderTree,
  Images,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelsTopLeft,
  Settings,
  Users,
  X,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth/guard";
import { logoutAction } from "@/app/admin/actions";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  adminOnly?: boolean;
}

const NAV: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/collections", label: "Collections", icon: FolderTree },
  { href: "/admin/cards", label: "Home cards", icon: PanelsTopLeft },
  { href: "/admin/media", label: "Media", icon: Images },
  { href: "/admin/settings", label: "Site settings", icon: Settings },
  { href: "/admin/users", label: "Users", icon: Users, adminOnly: true },
];

export function AdminShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = NAV.filter((i) => !i.adminOnly || user.role === "admin");

  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`));

  const nav = (
    <nav aria-label="CMS sections" className="flex flex-1 flex-col gap-1">
      {items.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          onClick={() => setOpen(false)}
          aria-current={isActive(href) ? "page" : undefined}
          className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
            isActive(href) ? "bg-paper/10 text-paper" : "text-paper/60 hover:bg-paper/5 hover:text-paper"
          }`}
        >
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.6} />
          {label}
        </Link>
      ))}
    </nav>
  );

  const sidebarInner = (
    <>
      <div className="px-3 pb-6">
        <Link href="/admin" onClick={() => setOpen(false)} className="block">
          <span className="font-display text-2xl text-paper">Sri Gurukripa</span>
          <span className="mt-0.5 block text-[10px] font-semibold tracking-[0.2em] text-paper/45 uppercase">Saree studio</span>
        </Link>
      </div>
      {nav}
      <div className="mt-6 space-y-1 border-t border-paper/10 pt-4">
        <Link
          href="/"
          target="_blank"
          className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-paper/60 transition-colors hover:bg-paper/5 hover:text-paper"
        >
          <ExternalLink className="h-[18px] w-[18px]" strokeWidth={1.6} />
          View website
        </Link>
        <form action={logoutAction}>
          <button
            type="submit"
            className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm text-paper/60 transition-colors hover:bg-paper/5 hover:text-paper"
          >
            <LogOut className="h-[18px] w-[18px]" strokeWidth={1.6} />
            Sign out
          </button>
        </form>
        <div className="mt-3 flex items-center gap-3 rounded-md bg-paper/5 px-3 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-clay text-xs font-semibold text-white">
            {user.name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-paper">{user.name}</p>
            <p className="truncate text-[11px] text-paper/45 capitalize">{user.role}</p>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[#f4f1ec] text-ink">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-ink px-4 py-6 lg:flex">{sidebarInner}</aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-paper px-4 lg:hidden">
        <Link href="/admin" className="font-display text-xl">
          Sri Gurukripa <span className="font-sans text-[10px] font-semibold tracking-[0.18em] text-ink-muted uppercase">CMS</span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open CMS menu"
          aria-expanded={open}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-paper-dim"
        >
          <Menu className="h-5 w-5" strokeWidth={1.6} />
        </button>
      </div>

      {/* Mobile drawer */}
      <div className={`fixed inset-0 z-40 lg:hidden ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
        <button type="button" aria-label="Close menu" tabIndex={open ? 0 : -1} onClick={() => setOpen(false)} className={`absolute inset-0 bg-ink/50 transition-opacity ${open ? "opacity-100" : "opacity-0"}`} />
        <div className={`absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col bg-ink px-4 py-6 transition-transform duration-300 ${open ? "translate-x-0" : "-translate-x-full"}`}>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="mb-4 ml-auto inline-flex h-10 w-10 items-center justify-center rounded-full text-paper/70 hover:bg-paper/10 hover:text-paper">
            <X className="h-5 w-5" strokeWidth={1.6} />
          </button>
          {sidebarInner}
        </div>
      </div>

      <main className="lg:pl-60">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10">{children}</div>
      </main>
    </div>
  );
}
