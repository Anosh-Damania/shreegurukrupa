import Link from "next/link";
import { ArrowRight, ArrowUpRight, Layers } from "lucide-react";
import { MediaImage } from "@/components/ui/media-image";
import type { PublicCardItem } from "@/lib/services/catalog-service";

/** Visual card for a cluster or product in a tree listing. */
export function CollectionCard({ item, priority = false }: { item: PublicCardItem; priority?: boolean }) {
  const isCluster = item.kind === "cluster";
  const meta = isCluster
    ? `${item.productCount} ${item.productCount === 1 ? "piece" : "pieces"}`
    : item.priceDisplay || "View piece";

  return (
    <Link href={item.href} className="group block focus-visible:outline-offset-4">
      <article>
        <div className="img-frame aspect-[4/5] rounded-xs bg-paper-dim">
          {item.cover ? (
            <MediaImage
              media={item.cover}
              sizes="(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw"
              priority={priority}
              altFallback={item.name}
              className="transition-transform duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.045]"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-sand to-paper-dim">
              <span className="font-display text-3xl text-ink/25">{item.name.slice(0, 1)}</span>
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/25 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />

          {isCluster ? (
            <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-paper/90 px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] text-ink uppercase backdrop-blur-sm">
              <Layers className="h-3 w-3" strokeWidth={1.75} aria-hidden />
              Collection
            </span>
          ) : item.isFeatured ? (
            <span className="absolute top-3 left-3 rounded-full bg-paper/90 px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] text-ink uppercase backdrop-blur-sm">
              Featured
            </span>
          ) : null}

          <span className="absolute right-3 bottom-3 inline-flex h-9 w-9 translate-y-1.5 items-center justify-center rounded-full bg-paper text-ink opacity-0 shadow-card transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100">
            <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} aria-hidden />
          </span>
        </div>

        <div className="pt-3.5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-display text-[1.15rem] leading-snug text-ink transition-colors group-hover:text-clay-deep sm:text-[1.22rem]">
              {item.name}
            </h3>
            {!isCluster && item.priceDisplay ? (
              <span className="shrink-0 text-sm font-medium text-ink-soft tabular-nums">{item.priceDisplay}</span>
            ) : null}
          </div>
          {isCluster ? (
            <p className="mt-1 text-xs tracking-[0.08em] text-ink-muted uppercase">{meta}</p>
          ) : item.description ? (
            <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-ink-muted">{item.description}</p>
          ) : null}
        </div>
      </article>
    </Link>
  );
}

/** Small horizontal product card used in strips ("More from this collection"). */
export function ProductMiniCard({ item }: { item: PublicCardItem }) {
  return (
    <Link href={item.href} className="group flex w-[64%] shrink-0 flex-col sm:w-[44%] md:w-[31%] lg:w-[23%]">
      <div className="img-frame aspect-[4/5] rounded-xs">
        {item.cover ? (
          <MediaImage
            media={item.cover}
            sizes="(min-width: 1024px) 22vw, (min-width: 640px) 40vw, 60vw"
            altFallback={item.name}
            className="transition-transform duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-sand to-paper-dim" />
        )}
      </div>
      <div className="flex items-baseline justify-between gap-2 pt-3">
        <h3 className="font-display text-base leading-snug text-ink group-hover:text-clay-deep">{item.name}</h3>
        {item.priceDisplay ? <span className="shrink-0 text-sm text-ink-soft tabular-nums">{item.priceDisplay}</span> : null}
      </div>
      {item.kind === "cluster" ? <p className="mt-0.5 text-[11px] tracking-[0.12em] text-ink-muted uppercase">Collection</p> : null}
    </Link>
  );
}

/** Showcase card used on the home page. Falls back to a non-interactive article without a link. */
export function ShowcaseCard({
  card,
  index = 0,
  className = "",
}: {
  card: { id: string; title: string; subtitle: string; description: string; media: { id: string; width: number; height: number; altText?: string | null } | null; href: string | null };
  index?: number;
  className?: string;
}) {
  const inner = (
    <article className={`group relative flex h-full flex-col overflow-hidden rounded-xs bg-ink text-paper ${className}`}>
      <div className="img-frame aspect-[4/5] sm:aspect-[3/4]">
        {card.media ? (
          <MediaImage
            media={card.media}
            sizes="(min-width: 1024px) 50vw, 100vw"
            altFallback={card.title}
            className="opacity-95 transition-all duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-ink-soft to-ink" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/15 to-transparent" />
      </div>

      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
        {card.subtitle ? (
          <p className="eyebrow mb-2 text-paper/70">
            {String(index + 1).padStart(2, "0")} — {card.subtitle}
          </p>
        ) : null}
        <h3 className="font-display text-[1.65rem] leading-[1.1] sm:text-3xl lg:text-[2.1rem]">{card.title}</h3>
        {card.description ? (
          <p className="mt-2 line-clamp-2 max-w-md text-sm leading-relaxed text-paper/75">{card.description}</p>
        ) : null}
        {card.href ? (
          <span className="mt-4 inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] uppercase">
            Discover
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-500 group-hover:translate-x-1" strokeWidth={1.75} aria-hidden />
          </span>
        ) : null}
      </div>
    </article>
  );

  if (!card.href) return inner;
  return (
    <Link href={card.href} className="block h-full focus-visible:outline-offset-4">
      {inner}
    </Link>
  );
}
