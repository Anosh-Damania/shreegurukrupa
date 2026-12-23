"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { CollectionCard } from "@/components/public/cards";
import { Reveal } from "@/components/public/reveal";
import { LISTING_PAGE_SIZE } from "@/lib/domain/listing";
import type { PublicCardItem } from "@/lib/services/catalog-service";

interface PagedListingProps {
  /** Tree slug and node path segments (empty for the tree root) used to fetch more pages. */
  tree: string;
  path?: string[];
  /** When set, only children of this kind are paged (clusters and products share a page but have separate sections). */
  kind?: "cluster" | "product";
  /** First page, already rendered on the server so the listing works without JavaScript. */
  initialItems: PublicCardItem[];
  total: number;
  /** Cards on the first row load eagerly (above the fold). */
  priorityCount?: number;
  /** Label read out by assistive tech when more cards are being fetched. */
  loadingLabel?: string;
  /** Noun used in the progress line and error message ("piece" / "collection"). */
  noun?: { singular: string; plural: string };
}

type Status = "idle" | "loading" | "error" | "done";

interface ListingResponse {
  items: PublicCardItem[];
  total: number;
  nextOffset: number | null;
}

/**
 * Grid of catalogue cards that starts with the server-rendered first page and fetches
 * further pages from `/api/listing` as the visitor scrolls (IntersectionObserver), with a
 * visible "Load more" button as an accessible fallback and for environments where the
 * observer is unavailable. Each fetched card still lazy-loads its own responsive image.
 */
export function PagedListing(props: PagedListingProps) {
  const { tree, path = [], kind } = props;
  // If the visitor opens another collection and React reuses this component instance, the
  // keyed inner component is remounted so loaded pages and status never leak across listings.
  const listingKey = `${tree}|${path.join("/")}|${kind ?? ""}`;
  return <PagedListingInner key={listingKey} {...props} />;
}

function PagedListingInner({
  tree,
  path = [],
  kind,
  initialItems,
  total,
  priorityCount = 4,
  loadingLabel = "Loading more pieces",
  noun = { singular: "piece", plural: "pieces" },
}: PagedListingProps) {
  const pathKey = path.join("/");
  const [items, setItems] = useState<PublicCardItem[]>(initialItems);
  const [nextOffset, setNextOffset] = useState<number | null>(
    initialItems.length < total ? initialItems.length : null,
  );
  const [knownTotal, setKnownTotal] = useState(total);
  const [status, setStatus] = useState<Status>("idle");
  const sentinelRef = useRef<HTMLDivElement>(null);
  // Guards against a click and the observer firing in the same tick before state updates.
  const inFlight = useRef(false);

  const loadMore = useCallback(async () => {
    if (nextOffset === null || status === "loading" || inFlight.current) return;
    inFlight.current = true;
    setStatus("loading");
    try {
      const params = new URLSearchParams({
        tree,
        offset: String(nextOffset),
        limit: String(LISTING_PAGE_SIZE),
      });
      if (pathKey) params.set("path", pathKey);
      if (kind) params.set("kind", kind);
      const res = await fetch(`/api/listing?${params.toString()}`, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`Listing request failed (${res.status})`);
      const data = (await res.json()) as ListingResponse;
      setItems((prev) => {
        // Guard against a repeated or overlapping response merging the same page twice.
        const seen = new Set(prev.map((i) => i.id));
        return [...prev, ...data.items.filter((i) => !seen.has(i.id))];
      });
      setKnownTotal(data.total);
      setNextOffset(data.nextOffset);
      setStatus(data.nextOffset === null ? "done" : "idle");
    } catch {
      setStatus("error");
    } finally {
      inFlight.current = false;
    }
  }, [tree, pathKey, kind, nextOffset, status]);

  useEffect(() => {
    const el = sentinelRef.current;
    // Only auto-fetch while idle; an error waits for the explicit "Try again" button.
    if (!el || typeof IntersectionObserver === "undefined" || nextOffset === null || status !== "idle") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      // Start fetching before the sentinel reaches the viewport so the next row is ready in time.
      { rootMargin: "600px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMore, nextOffset, status]);

  return (
    <div>
      <div className="mt-7 grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6 lg:gap-y-12">
        {items.map((item, index) => (
          <Reveal key={item.id} delay={(index % 4) * 60}>
            <CollectionCard item={item} priority={index < priorityCount} />
          </Reveal>
        ))}
      </div>

      <div ref={sentinelRef} aria-hidden className="h-px w-full" />

      <div className="mt-10 flex flex-col items-center gap-3">
        <p className="text-[11px] font-medium tracking-[0.16em] text-ink-muted uppercase" aria-live="polite">
          Showing {items.length} of {knownTotal} {knownTotal === 1 ? noun.singular : noun.plural}
        </p>

        {status === "error" ? (
          <p role="alert" className="text-sm text-clay-deep">
            More {noun.plural} could not be loaded just now. Check your connection and try again.
          </p>
        ) : null}

        {nextOffset !== null ? (
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={status === "loading"}
            aria-busy={status === "loading"}
            className="inline-flex items-center gap-2 rounded-full border border-ink px-6 py-2.5 text-[11px] font-semibold tracking-[0.18em] uppercase transition-colors hover:bg-ink hover:text-paper disabled:cursor-wait disabled:opacity-60"
          >
            {status === "loading" ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden />
                {loadingLabel}
              </>
            ) : status === "error" ? (
              "Try again"
            ) : (
              "Load more"
            )}
          </button>
        ) : null}
      </div>
    </div>
  );
}
