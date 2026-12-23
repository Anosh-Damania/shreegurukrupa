"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Fades content up when it scrolls into view. Content is visible by default in the
 * server-rendered HTML for accessibility and SEO (no `opacity: 0` in the markup). Once
 * hydrated, elements that are still below the viewport are hidden just before paint and
 * revealed by an IntersectionObserver; anything already on screen, or when JS/reduced
 * motion is unavailable, simply stays visible.
 */
export function Reveal({
  children,
  delay = 0,
  className = "",
  as: Tag = "div",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "section" | "li" | "article" | "header";
}) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const rect = el.getBoundingClientRect();
    // Already visible on screen: never hide it.
    if (rect.top < window.innerHeight * 0.94) return;

    el.classList.add("reveal");
    if (delay) el.style.setProperty("--reveal-delay", `${delay}ms`);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            el.classList.add("is-visible");
            observer.disconnect();
          }
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.04 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [delay]);

  return (
    <Tag ref={ref as never} className={className}>
      {children}
    </Tag>
  );
}
