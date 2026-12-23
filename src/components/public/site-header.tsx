"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, Search, X } from "lucide-react";
import { HashLink } from "@/components/public/hash-link";
import type { TreeNavItem } from "@/lib/services/catalog-service";

interface HeaderProps {
  brandName: string;
  announcement: string;
  trees: TreeNavItem[];
}

export function SiteHeader({ brandName, announcement, trees }: HeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  // The menu remembers which route it was opened on, so navigating automatically closes
  // it without a state-syncing effect.
  const [openOnPath, setOpenOnPath] = useState<string | null>(null);
  const pathname = usePathname();
  const menuOpen = openOnPath === pathname;
  const closeRef = useRef<HTMLButtonElement>(null);
  const setMenuOpen = (open: boolean) => setOpenOnPath(open ? pathname : null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Lock body scroll and handle Escape while the menu is open.
  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenOnPath(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <>
      {announcement ? (
        <div className="relative z-50 bg-ink px-4 py-2 text-center text-[11px] font-medium tracking-[0.14em] text-paper uppercase sm:text-xs">
          <span className="line-clamp-1">{announcement}</span>
        </div>
      ) : null}

      <header
        className={`sticky top-0 z-40 transition-all duration-500 ${
          scrolled ? "border-b border-line/80 bg-paper/90 backdrop-blur-md" : "border-b border-transparent bg-paper"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:h-[72px] sm:px-8 lg:px-12">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            className="-ml-1 inline-flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-paper-dim md:hidden"
          >
            <Menu className="h-5 w-5" strokeWidth={1.5} aria-hidden />
          </button>

          <nav aria-label="Collections" className="hidden items-center gap-8 md:flex">
            {trees.map((tree) => (
              <Link
                key={tree.slug}
                href={`/${tree.slug}`}
                className={`link-underline text-[13px] font-medium tracking-[0.14em] uppercase transition-colors ${
                  pathname === `/${tree.slug}` || pathname.startsWith(`/${tree.slug}/`) ? "text-clay" : "text-ink hover:text-clay"
                }`}
              >
                {tree.name}
              </Link>
            ))}
          </nav>

          <Link
            href="/"
            className="absolute left-1/2 -translate-x-1/2 font-display text-[22px] tracking-[-0.01em] text-ink sm:text-2xl"
            aria-label={`${brandName} home`}
          >
            {brandName}
          </Link>

          <div className="flex items-center gap-1">
            <Link
              href="/search"
              aria-label="Search the collection"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-paper-dim"
            >
              <Search className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden />
            </Link>
            <HashLink
              href="/#visit"
              className="hidden rounded-full border border-ink px-5 py-2 text-[11px] font-semibold tracking-[0.18em] uppercase transition-colors hover:bg-ink hover:text-paper md:inline-block"
            >
              Visit
            </HashLink>
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      <div
        id="mobile-menu"
        className={`fixed inset-0 z-50 md:hidden ${menuOpen ? "pointer-events-auto" : "pointer-events-none"}`}
        aria-hidden={!menuOpen}
      >
        <button
          type="button"
          tabIndex={menuOpen ? 0 : -1}
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
          className={`absolute inset-0 bg-ink/40 backdrop-blur-[2px] transition-opacity duration-300 ${
            menuOpen ? "opacity-100" : "opacity-0"
          }`}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Site menu"
          className={`absolute inset-y-0 left-0 flex w-[86%] max-w-sm flex-col bg-paper shadow-lift transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            menuOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between px-6 pt-5 pb-4">
            <span className="eyebrow text-ink-muted">Browse</span>
            <button
              ref={closeRef}
              type="button"
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => setMenuOpen(false)}
              aria-label="Close menu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-paper-dim"
            >
              <X className="h-5 w-5" strokeWidth={1.5} aria-hidden />
            </button>
          </div>

          <nav aria-label="Collections" className="flex-1 overflow-y-auto px-6 pb-8">
            <Link
              href="/"
              tabIndex={menuOpen ? 0 : -1}
              className="flex items-baseline justify-between border-b border-line py-4 font-display text-3xl text-ink"
            >
              Home
            </Link>
            {trees.map((tree) => (
              <div key={tree.slug} className="border-b border-line py-4">
                <Link
                  href={`/${tree.slug}`}
                  tabIndex={menuOpen ? 0 : -1}
                  className="flex items-baseline justify-between font-display text-3xl text-ink"
                >
                  {tree.name}
                </Link>
                {tree.children.length > 0 ? (
                  <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                    {tree.children.map((child) => (
                      <li key={child.slug}>
                        <Link
                          href={`/${tree.slug}/${child.slug}`}
                          tabIndex={menuOpen ? 0 : -1}
                          className="text-sm text-ink-soft hover:text-clay"
                        >
                          {child.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
            <div className="mt-8 flex flex-col gap-4">
              <Link
                href="/search"
                tabIndex={menuOpen ? 0 : -1}
                className="inline-flex items-center gap-2 text-sm font-medium tracking-wide text-ink-soft hover:text-clay"
              >
                <Search className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Search the collection
              </Link>
              <HashLink
                href="/#visit"
                tabIndex={menuOpen ? 0 : -1}
                onClick={() => setMenuOpen(false)}
                className="inline-flex w-fit items-center rounded-full border border-ink px-6 py-2.5 text-[11px] font-semibold tracking-[0.18em] uppercase"
              >
                Visit the showroom
              </HashLink>
            </div>
          </nav>
        </div>
      </div>
    </>
  );
}
