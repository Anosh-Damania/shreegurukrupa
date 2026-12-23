import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, MapPin, Sparkles } from "lucide-react";
import { MediaImage } from "@/components/ui/media-image";
import { Reveal } from "@/components/public/reveal";
import { ShowcaseCard } from "@/components/public/cards";
import type { HomeData } from "@/lib/services/catalog-service";
import { splitParagraphs } from "@/lib/domain/text";

/* -------------------------------------------------------------------------- */
/*  Hero                                                                       */
/* -------------------------------------------------------------------------- */

export function Hero({ data }: { data: HomeData }) {
  const { settings, heroMedia } = data;

  return (
    <section className="relative overflow-hidden bg-paper">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-0 lg:min-h-[calc(100svh-7rem)] lg:grid-cols-12">
        {/* Copy */}
        <div className="relative z-10 order-2 px-5 pt-9 pb-12 sm:px-8 sm:pt-12 lg:order-1 lg:col-span-6 lg:px-12 lg:py-24 xl:pl-16">
          <div className="animate-rise">
            {settings.heroEyebrow ? (
              <p className="eyebrow flex items-center gap-3 text-clay-deep">
                <span className="inline-block h-px w-8 bg-clay" aria-hidden />
                {settings.heroEyebrow}
              </p>
            ) : null}

            <h1 className="font-display mt-5 text-[2.65rem] leading-[1.04] text-ink sm:text-6xl lg:text-[4.25rem] xl:text-[4.75rem]">
              {settings.heroTitle}
            </h1>

            {settings.heroSubtitle ? (
              <p className="mt-6 max-w-md text-[15px] leading-relaxed text-ink-soft sm:text-base lg:max-w-lg">
                {settings.heroSubtitle}
              </p>
            ) : null}

            {(settings.heroPrimaryLabel && settings.heroPrimaryHref) ||
            (settings.heroSecondaryLabel && settings.heroSecondaryHref) ? (
              <div className="mt-9 flex flex-wrap items-center gap-3 sm:gap-4">
                {settings.heroPrimaryLabel && settings.heroPrimaryHref ? (
                  <Link
                    href={settings.heroPrimaryHref}
                    className="group inline-flex items-center gap-2.5 rounded-full bg-ink px-7 py-3.5 text-[11px] font-semibold tracking-[0.2em] text-paper uppercase transition-all duration-300 hover:bg-clay-deep"
                  >
                    {settings.heroPrimaryLabel}
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-500 group-hover:translate-x-1" strokeWidth={1.75} aria-hidden />
                  </Link>
                ) : null}
                {settings.heroSecondaryLabel && settings.heroSecondaryHref ? (
                  <Link
                    href={settings.heroSecondaryHref}
                    className="link-underline inline-flex items-center gap-2 px-2 py-3.5 text-[11px] font-semibold tracking-[0.2em] text-ink uppercase hover:text-clay-deep"
                  >
                    {settings.heroSecondaryLabel}
                  </Link>
                ) : null}
              </div>
            ) : null}

            {data.trees.length > 0 ? (
              <div className="mt-12 hidden items-center gap-5 lg:flex">
                <span className="eyebrow text-ink-muted">Browse</span>
                <span className="h-px flex-1 bg-line" aria-hidden />
                <ul className="flex items-center gap-5">
                  {data.trees.map((tree) => (
                    <li key={tree.slug}>
                      <Link
                        href={`/${tree.slug}`}
                        className="link-underline text-[13px] font-medium tracking-wide text-ink-soft hover:text-clay-deep"
                      >
                        {tree.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>

        {/* Image */}
        <div className="relative order-1 lg:order-2 lg:col-span-6 lg:self-stretch">
          <div className="relative h-[62svh] min-h-[380px] max-h-[720px] w-full overflow-hidden bg-sand sm:h-[68svh] lg:h-full lg:max-h-none lg:min-h-[560px]">
            {heroMedia ? (
              <MediaImage
                media={heroMedia}
                priority
                sizes="(min-width: 1024px) 50vw, 100vw"
                altFallback={settings.heroTitle}
                className="h-full w-full animate-fade object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-sand via-paper-dim to-rose/40">
                <span className="font-display text-6xl text-ink/15 sm:text-8xl">{settings.brandName.slice(0, 1)}</span>
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/20 via-transparent to-transparent lg:bg-gradient-to-r lg:from-paper/25 lg:via-transparent" />

            {settings.tagline ? (
              <div className="absolute right-4 bottom-4 left-4 sm:right-6 sm:bottom-6 sm:left-auto sm:max-w-[260px]">
                <div className="rounded-xs border border-white/25 bg-paper/85 px-4 py-3 shadow-card backdrop-blur-md">
                  <p className="text-[13px] leading-relaxed text-ink">{settings.tagline}</p>
                </div>
              </div>
            ) : null}

            <a
              href="#showcase"
              aria-label="Scroll to the collection highlights"
              className="absolute bottom-5 left-5 hidden h-11 w-11 items-center justify-center rounded-full border border-ink/15 bg-paper/80 text-ink backdrop-blur-sm transition-transform duration-300 hover:translate-y-1 lg:inline-flex"
            >
              <ArrowDown className="h-4 w-4" strokeWidth={1.5} aria-hidden />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  Ribbon: repeated brand values / reassurance strip                          */
/* -------------------------------------------------------------------------- */

export function ValueRibbon({ points }: { points: string[] }) {
  if (points.length === 0) return null;
  const row = [...points, ...points];
  return (
    <section aria-label="What makes us different" className="overflow-hidden border-y border-line bg-paper-dim py-4">
      <div className="flex w-max animate-marquee items-center gap-10 pr-10 will-change-transform hover:[animation-play-state:paused]">
        {row.map((point, i) => (
          <span key={i} className="inline-flex items-center gap-3 text-[11px] font-medium tracking-[0.18em] text-ink-soft uppercase whitespace-nowrap">
            <Sparkles className="h-3.5 w-3.5 text-clay" strokeWidth={1.5} aria-hidden />
            {point}
          </span>
        ))}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  Showcase cards (from the CMS)                                              */
/* -------------------------------------------------------------------------- */

export function ShowcaseSection({ cards }: { cards: HomeData["cards"] }) {
  if (cards.length === 0) return null;
  return (
    <section id="showcase" className="scroll-mt-24 bg-paper py-16 sm:py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <Reveal className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow text-clay-deep">The edit</p>
            <h2 className="font-display mt-3 max-w-xl text-3xl leading-[1.1] sm:text-4xl lg:text-[2.85rem]">
              Pieces chosen for the season, and the stories behind them.
            </h2>
          </div>
          <span className="hidden text-[11px] font-medium tracking-[0.18em] text-ink-muted uppercase sm:inline-block">
            {String(cards.length).padStart(2, "0")} highlights
          </span>
        </Reveal>

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:mt-14 lg:gap-6">
          {cards.map((card, index) => (
            <Reveal
              key={card.id}
              delay={(index % 2) * 90}
              className={index === 0 ? "sm:col-span-2 lg:col-span-1 lg:row-span-2" : ""}
            >
              <ShowcaseCard card={card} index={index} className={index === 0 ? "lg:min-h-[640px]" : ""} />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  Featured products                                                          */
/* -------------------------------------------------------------------------- */

export function FeaturedProducts({ products }: { products: HomeData["featuredProducts"] }) {
  if (products.length === 0) return null;
  return (
    <section className="bg-paper-dim/60 py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <Reveal className="flex items-end justify-between gap-6">
          <div>
            <p className="eyebrow text-clay-deep">In focus</p>
            <h2 className="font-display mt-3 text-3xl leading-[1.1] sm:text-4xl lg:text-[2.6rem]">This season&apos;s pieces</h2>
          </div>
        </Reveal>

        <div className="mt-9 grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-5 lg:mt-12 lg:grid-cols-4 lg:gap-x-6">
          {products.map((product, index) => (
            <Reveal key={product.id} delay={(index % 4) * 70}>
              <Link href={product.href} className="group block">
                <div className="img-frame aspect-[4/5] rounded-xs">
                  {product.cover ? (
                    <MediaImage
                      media={product.cover}
                      sizes="(min-width: 1024px) 24vw, 50vw"
                      altFallback={product.name}
                      className="transition-transform duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-sand to-paper-dim" />
                  )}
                  <span className="absolute right-3 bottom-3 inline-flex h-9 w-9 translate-y-1.5 items-center justify-center rounded-full bg-paper text-ink opacity-0 shadow-card transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100">
                    <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-3 pt-3">
                  <h3 className="font-display text-[1.05rem] leading-snug text-ink transition-colors group-hover:text-clay-deep sm:text-[1.15rem]">
                    {product.name}
                  </h3>
                  {product.priceDisplay ? (
                    <span className="shrink-0 text-sm text-ink-soft tabular-nums">{product.priceDisplay}</span>
                  ) : null}
                </div>
                {product.description ? (
                  <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-ink-muted">{product.description}</p>
                ) : null}
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  Collections overview                                                       */
/* -------------------------------------------------------------------------- */

export function CollectionsOverview({ trees }: { trees: HomeData["trees"] }) {
  if (trees.length === 0) return null;
  return (
    <section className="bg-paper py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <Reveal>
          <p className="eyebrow text-clay-deep">Wander the house</p>
          <h2 className="font-display mt-3 text-3xl leading-[1.1] sm:text-4xl lg:text-[2.6rem]">Our collections</h2>
        </Reveal>
        <div className="mt-9 grid grid-cols-1 gap-px overflow-hidden rounded-xs border border-line bg-line sm:grid-cols-2 lg:mt-12 lg:grid-cols-3">
          {trees.map((tree, index) => (
            <Reveal key={tree.slug} delay={index * 80} className="bg-paper">
              <Link href={`/${tree.slug}`} className="group flex h-full flex-col justify-between gap-8 p-7 transition-colors duration-500 hover:bg-paper-dim sm:p-9">
                <div>
                  <span className="eyebrow text-ink-muted">{String(index + 1).padStart(2, "0")}</span>
                  <h3 className="font-display mt-4 text-2xl text-ink transition-colors group-hover:text-clay-deep sm:text-3xl">
                    {tree.name}
                  </h3>
                  {tree.description ? (
                    <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink-soft">{tree.description}</p>
                  ) : null}
                </div>
                <span className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] text-ink uppercase">
                  Explore
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-500 group-hover:translate-x-1.5" strokeWidth={1.75} aria-hidden />
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  Story                                                                      */
/* -------------------------------------------------------------------------- */

export function StorySection({ data }: { data: HomeData }) {
  const { settings, storyMedia } = data;
  if (!settings.storyTitle && !settings.storyBody && !storyMedia) return null;
  const paragraphs = splitParagraphs(settings.storyBody ?? "");

  return (
    <section id="story" className="scroll-mt-24 bg-ink py-16 text-paper sm:py-20 lg:py-28">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-16 lg:px-12">
        <Reveal className="lg:col-span-5">
          <div className="img-frame aspect-[4/5] max-h-[640px] w-full rounded-xs bg-ink-soft">
            {storyMedia ? (
              <MediaImage media={storyMedia} sizes="(min-width: 1024px) 40vw, 100vw" altFallback={settings.storyTitle ?? "Our story"} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center bg-gradient-to-br from-ink-soft to-ink">
                <span className="font-display text-6xl text-paper/15">{settings.brandName.slice(0, 1)}</span>
              </div>
            )}
          </div>
        </Reveal>

        <div className="flex flex-col justify-center lg:col-span-7">
          <Reveal>
            {settings.storyEyebrow ? <p className="eyebrow text-rose">{settings.storyEyebrow}</p> : null}
            {settings.storyTitle ? (
              <h2 className="font-display mt-4 text-3xl leading-[1.1] sm:text-4xl lg:text-[2.9rem]">{settings.storyTitle}</h2>
            ) : null}
          </Reveal>

          {paragraphs.length > 0 ? (
            <Reveal delay={90} className="mt-6 space-y-4 text-[15px] leading-relaxed text-paper/75 sm:text-base">
              {paragraphs.map((p, i) => (
                <p key={i} className={i === 0 ? "text-paper/90" : undefined}>
                  {p}
                </p>
              ))}
            </Reveal>
          ) : null}

          {settings.storyPoints.length > 0 ? (
            <Reveal delay={140}>
              <ul className="mt-9 divide-y divide-paper/12 border-y border-paper/12">
                {settings.storyPoints.map((point, i) => (
                  <li key={i} className="flex items-start gap-4 py-4">
                    <span className="eyebrow mt-1 shrink-0 text-rose">{String(i + 1).padStart(2, "0")}</span>
                    <span className="text-[15px] leading-relaxed text-paper/90">{point}</span>
                  </li>
                ))}
              </ul>
            </Reveal>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  Visit                                                                      */
/* -------------------------------------------------------------------------- */

export function VisitSection({ settings }: { settings: HomeData["settings"] }) {
  const hasAny = settings.address || settings.contactEmail || settings.contactPhone || settings.footerNote;
  if (!hasAny) return null;

  return (
    <section id="visit" className="scroll-mt-24 bg-paper py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <Reveal className="grid grid-cols-1 gap-10 rounded-xs border border-line bg-paper-dim/50 p-7 sm:p-10 lg:grid-cols-12 lg:p-14">
          <div className="lg:col-span-6">
            <p className="eyebrow text-clay-deep">Visit</p>
            <h2 className="font-display mt-3 text-3xl leading-[1.1] sm:text-4xl lg:text-[2.6rem]">
              See the fabrics in person.
            </h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink-soft">
              This is a showcase, not an online shop. Every piece can be seen and tried at our showroom — write to us and we will
              set aside time for you.
            </p>
            {settings.footerNote ? <p className="mt-5 text-sm text-ink-muted">{settings.footerNote}</p> : null}
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:col-span-6">
            {settings.address ? (
              <div className="rounded-xs bg-paper p-5">
                <MapPin className="h-5 w-5 text-clay" strokeWidth={1.5} aria-hidden />
                <p className="eyebrow mt-4 text-ink-muted">Showroom</p>
                <p className="mt-2 text-[15px] leading-relaxed whitespace-pre-line text-ink">{settings.address}</p>
              </div>
            ) : null}
            <div className="flex flex-col gap-6">
              {settings.contactPhone ? (
                <div className="rounded-xs bg-paper p-5">
                  <p className="eyebrow text-ink-muted">Call</p>
                  <a
                    href={`tel:${settings.contactPhone.replace(/[^\d+]/g, "")}`}
                    className="link-underline mt-2 inline-block text-[15px] text-ink"
                  >
                    {settings.contactPhone}
                  </a>
                </div>
              ) : null}
              {settings.contactEmail ? (
                <div className="rounded-xs bg-paper p-5">
                  <p className="eyebrow text-ink-muted">Write</p>
                  <a href={`mailto:${settings.contactEmail}`} className="link-underline mt-2 inline-block text-[15px] break-all text-ink">
                    {settings.contactEmail}
                  </a>
                </div>
              ) : null}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
