import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowLeft, ArrowRight, Layers } from "lucide-react";
import { ProductMiniCard } from "@/components/public/cards";
import { Breadcrumbs } from "@/components/public/breadcrumbs";
import { HashLink } from "@/components/public/hash-link";
import { PagedListing } from "@/components/public/paged-listing";
import { ProductGallery } from "@/components/public/product-gallery";
import { ListingHeading } from "@/components/public/tree-parts";
import { LISTING_PAGE_SIZE, paginateListing } from "@/lib/domain/listing";
import { getTreePage, resolveRedirect } from "@/lib/services/catalog-service";
import { toKeyId } from "@/lib/domain/text";

export const dynamic = "force-dynamic";

type Params = { treeSlug: string; path: string[] };

function decodeSegments(segments: string[]): string[] | null {
  try {
    const decoded = segments.map((s) => decodeURIComponent(s));
    // Reject anything that is not a clean single path segment.
    if (decoded.some((s) => s.length === 0 || s.includes("/") || s.includes("\\") || s === "." || s === "..")) return null;
    return decoded;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { treeSlug, path } = await params;
  const segments = decodeSegments(path);
  if (!segments) return { title: "Not found" };
  const page = await getTreePage(treeSlug, segments);
  if (!page || page.kind === "tree") return { title: "Not found" };

  const description =
    page.node.description.length > 0 ? page.node.description.slice(0, 160) : `Discover ${page.node.name} at ${page.tree.name}.`;
  const canonical = `/${page.tree.slug}/${segments.join("/")}`;

  return {
    title: page.node.name,
    description,
    alternates: { canonical },
    openGraph: {
      title: page.node.name,
      description,
      type: "website",
      images: page.kind === "product" && page.media[0] ? [{ url: `/media/${page.media[0].id}/w/1280` }] : undefined,
    },
  };
}

export default async function TreePathPage({ params }: { params: Promise<Params> }) {
  const { treeSlug, path } = await params;
  const segments = decodeSegments(path);
  if (!segments) notFound();

  const page = await getTreePage(treeSlug, segments);
  if (!page) {
    // Old URL after a rename/move: 308 to the node's current location when known.
    const moved = await resolveRedirect(treeSlug, segments);
    if (moved && moved !== `/${treeSlug}/${segments.join("/")}`) permanentRedirect(moved);
    notFound();
  }
  if (page.kind === "tree") notFound();

  if (page.kind === "cluster") return <ClusterView page={page} />;
  return <ProductView page={page} />;
}

type ClusterPage = Extract<Awaited<ReturnType<typeof getTreePage>>, { kind: "cluster" }>;
type ProductPage = Extract<Awaited<ReturnType<typeof getTreePage>>, { kind: "product" }>;

/* -------------------------------------------------------------------------- */
/*  Cluster page: children are shown as cards, linking to their own pages      */
/* -------------------------------------------------------------------------- */

function ClusterView({ page }: { page: ClusterPage }) {
  const { tree, node, ancestors, children } = page;
  const clusters = children.filter((c) => c.kind === "cluster");
  const products = children.filter((c) => c.kind === "product");
  const parentCrumb = ancestors.length > 0 ? ancestors[ancestors.length - 1] : { name: tree.name, href: `/${tree.slug}` };
  const isEmpty = children.length === 0;
  const ownPath = [...ancestors.map((a) => slugFromHref(a.href)), node.slug];
  const firstClusters = paginateListing(clusters, 0, LISTING_PAGE_SIZE);
  const firstProducts = paginateListing(products, 0, LISTING_PAGE_SIZE);

  return (
    <div className="bg-paper">
      <header className="border-b border-line bg-paper-dim/50">
        <div className="mx-auto max-w-7xl px-5 pt-8 pb-10 sm:px-8 sm:pt-10 sm:pb-14 lg:px-12">
          <Breadcrumbs
            items={[
              { name: "Home", href: "/" },
              { name: tree.name, href: `/${tree.slug}` },
              ...ancestors.map((a) => ({ name: a.name, href: a.href })),
              { name: node.name, href: `/${tree.slug}/${[...ancestors.map((a) => slugFromHref(a.href)), node.slug].join("/")}` },
            ]}
          />
          <div className="mt-6 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-3xl">
              <p className="eyebrow inline-flex items-center gap-2 text-clay-deep">
                <Layers className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                {clusters.length > 0 ? "Collection" : "Selection"}
              </p>
              <h1 className="font-display mt-3 text-[2.3rem] leading-[1.05] sm:text-5xl lg:text-[3.5rem]">{node.name}</h1>
              {node.description ? (
                <p className="mt-5 max-w-2xl text-[15px] leading-relaxed whitespace-pre-line text-ink-soft sm:text-base">
                  {node.description}
                </p>
              ) : null}
            </div>
            {!isEmpty ? (
              <p className="shrink-0 text-[11px] font-medium tracking-[0.16em] text-ink-muted uppercase">
                {products.length > 0 ? `${products.length} ${products.length === 1 ? "piece" : "pieces"}` : null}
                {products.length > 0 && clusters.length > 0 ? " · " : null}
                {clusters.length > 0 ? `${clusters.length} ${clusters.length === 1 ? "collection" : "collections"}` : null}
              </p>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14 lg:px-12 lg:py-16">
        {isEmpty ? (
          <div className="flex flex-col items-center rounded-xs border border-dashed border-line bg-paper-dim/40 px-6 py-20 text-center">
            <p className="font-display text-2xl text-ink">This collection is being curated</p>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink-muted">
              New pieces will appear here soon. In the meantime, explore the rest of {tree.name}.
            </p>
            <Link
              href={parentCrumb.href}
              className="mt-6 inline-flex items-center gap-2 rounded-full border border-ink px-5 py-2.5 text-[11px] font-semibold tracking-[0.18em] uppercase transition-colors hover:bg-ink hover:text-paper"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Back to {parentCrumb.name}
            </Link>
          </div>
        ) : (
          <>
            {clusters.length > 0 ? (
              <section aria-label="Sub-collections">
                <ListingHeading title="Explore" count={clusters.length} unit="collection" />
                <PagedListing
                  tree={tree.slug}
                  path={ownPath}
                  kind="cluster"
                  initialItems={firstClusters.items}
                  total={clusters.length}
                  loadingLabel="Loading more collections"
                  noun={{ singular: "collection", plural: "collections" }}
                />
              </section>
            ) : null}

            {products.length > 0 ? (
              <section aria-label="Pieces" className={clusters.length > 0 ? "mt-16 sm:mt-20" : ""}>
                <ListingHeading title={clusters.length > 0 ? "Pieces in this collection" : "Pieces"} count={products.length} unit="piece" />
                <PagedListing
                  tree={tree.slug}
                  path={ownPath}
                  kind="product"
                  initialItems={firstProducts.items}
                  total={products.length}
                  priorityCount={clusters.length === 0 ? 4 : 0}
                />
              </section>
            ) : null}
          </>
        )}

        <BackLink href={parentCrumb.href} label={`Back to ${parentCrumb.name}`} />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Product page: gallery + story + open-ended specification table             */
/* -------------------------------------------------------------------------- */

function ProductView({ page }: { page: ProductPage }) {
  const { tree, node, ancestors, media, profile, siblings } = page;
  const parentCrumb = ancestors.length > 0 ? ancestors[ancestors.length - 1] : { name: tree.name, href: `/${tree.slug}` };
  const specs = profile ? Object.entries(profile.specifications).filter(([k]) => k.trim().length > 0) : [];

  return (
    <div className="bg-paper">
      <div className="mx-auto max-w-7xl px-5 pt-6 sm:px-8 sm:pt-8 lg:px-12">
        <Breadcrumbs
          items={[
            { name: "Home", href: "/" },
            { name: tree.name, href: `/${tree.slug}` },
            ...ancestors.map((a) => ({ name: a.name, href: a.href })),
            { name: node.name, href: `/${tree.slug}/${[...ancestors.map((a) => slugFromHref(a.href)), node.slug].join("/")}` },
          ]}
        />
      </div>

      <article className="mx-auto grid max-w-7xl grid-cols-1 gap-9 px-5 pt-6 pb-14 sm:px-8 sm:pt-8 lg:grid-cols-12 lg:gap-14 lg:px-12 lg:pb-20">
        {/* Gallery */}
        <div className="lg:col-span-7">
          <ProductGallery media={media} name={node.name} />
        </div>

        {/* Details */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-28">
            <p className="eyebrow text-clay-deep">{parentCrumb.name}</p>
            <h1 className="font-display mt-3 text-[2.2rem] leading-[1.06] text-ink sm:text-[2.7rem] lg:text-[2.9rem]">{node.name}</h1>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
              {profile?.priceDisplay ? (
                <p className="text-2xl font-light tracking-tight text-ink tabular-nums">{profile.priceDisplay}</p>
              ) : null}
              {profile?.sku ? (
                <p className="text-[11px] font-medium tracking-[0.16em] text-ink-muted uppercase">Ref. {profile.sku}</p>
              ) : null}
            </div>

            {node.description ? (
              <div className="mt-6 space-y-4 text-[15px] leading-[1.8] text-ink-soft">
                {node.description.split(/\n{2,}/).map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
              </div>
            ) : null}

            {specs.length > 0 ? (
              <section aria-labelledby="specifications-heading" className="mt-9">
                <h2 id="specifications-heading" className="eyebrow flex items-center gap-3 text-ink-muted">
                  <span>Specifications</span>
                  <span className="h-px flex-1 bg-line" aria-hidden />
                </h2>
                <dl className="mt-3 divide-y divide-line border-b border-line">
                  {specs.map(([key, value]) => (
                    <div key={key} id={`spec-${toKeyId(key)}`} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 py-3 text-[14px]">
                      <dt className="font-medium text-ink-soft">{key}</dt>
                      <dd className="break-words text-ink">{value || "—"}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}

            <div className="mt-9 rounded-xs border border-line bg-paper-dim/50 p-5 sm:p-6">
              <p className="eyebrow text-clay-deep">See it in person</p>
              <p className="mt-2.5 text-[14px] leading-relaxed text-ink-soft">
                This is a showcase — {node.name} is not sold online. Visit our showroom to see it up close and try it on.
              </p>
              <HashLink
                href="/#visit"
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-[11px] font-semibold tracking-[0.18em] text-paper uppercase transition-colors hover:bg-clay-deep"
              >
                Plan a visit
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
              </HashLink>
            </div>
          </div>
        </div>
      </article>

      {/* More from the collection */}
      {siblings.length > 0 ? (
        <section aria-label="More from this collection" className="border-t border-line bg-paper-dim/40 py-14 sm:py-16">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="eyebrow text-clay-deep">Keep exploring</p>
                <h2 className="font-display mt-2 text-2xl sm:text-3xl">More from {parentCrumb.name}</h2>
              </div>
              <Link
                href={parentCrumb.href}
                className="link-underline hidden shrink-0 text-[11px] font-semibold tracking-[0.18em] text-ink uppercase sm:inline-block"
              >
                View all
              </Link>
            </div>
            <div className="no-scrollbar -mx-5 mt-7 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-5 sm:overflow-visible sm:px-0 lg:grid-cols-4 lg:gap-6">
              {siblings.slice(0, 8).map((item) => (
                <div key={item.id} className="snap-start">
                  <ProductMiniCard item={item} />
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:px-12">
        <BackLink href={parentCrumb.href} label={`Back to ${parentCrumb.name}`} />
      </div>
    </div>
  );
}

function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="link-underline inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] text-ink uppercase hover:text-clay-deep">
      <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
      {label}
    </Link>
  );
}

/** The final slug of an href, e.g. `/silk/banarasi` -> `banarasi`. */
function slugFromHref(href: string): string {
  const parts = href.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}
