"use client";

import { usePathname } from "next/navigation";
import type { AnchorHTMLAttributes, MouseEvent } from "react";

/**
 * Anchor for links that point at a section of a page (`/#visit`, `/#story`, `#showcase`).
 *
 * On the same page the jump is handled directly in the browser (no RSC round trip, respects
 * reduced-motion). From another page the link stays a plain `<a>`: the browser performs a
 * normal document navigation and lands on the section as soon as the HTML paints, instead
 * of waiting for a client-side RSC fetch before it is allowed to scroll. Modifier-clicks
 * (new tab, etc.) are never intercepted.
 */
export function HashLink({
  href,
  onClick,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const pathname = usePathname();

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    let url: URL;
    try {
      url = new URL(href, window.location.href);
    } catch {
      return;
    }
    // External links, non-hash links, and hash links to another route: let the browser handle them.
    if (url.origin !== window.location.origin || !url.hash || url.pathname !== pathname) return;

    const id = decodeURIComponent(url.hash.slice(1));
    const target = document.getElementById(id);
    if (!target) return;

    e.preventDefault();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };

  return <a href={href} onClick={handleClick} {...rest} />;
}
