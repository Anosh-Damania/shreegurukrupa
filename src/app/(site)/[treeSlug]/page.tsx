import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/public/breadcrumbs";
import { PagedListing } from "@/components/public/paged-listing";
import { EmptyCollection, ListingHeading } from "@/components/public/tree-parts";
import { LISTING_PAGE_SIZE, paginateListing } from "@/lib/domain/listing";
import { getTreePage } from "@/lib/services/catalog-service";

// Pages render per request from the tagged data cache, so a build never needs the database
// and CMS edits (which invalidate cache tags) are visible immediately.
export const dynamic = "force-dynamic";

type Params = { treeSlug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { treeSlug } = await params;
  const page = await getTreePage(treeSlug, []);
  if (!page) return { title: "Not found" };
  return {
    title: page.tree.name,
    description: page.tree.description || undefined,
    alternates: { canonical: `/${page.tree.slug}` },
  };
}

export default async function TreeIndexPage({ params }: { params: Promise<Params> }) {
  const { treeSlug } = await params;
  const page = await getTreePage(treeSlug, []);
  if (!page || page.kind !== "tree") notFound();

  const { tree, children } = page;
  const clusters = children.filter((c) => c.kind === "cluster");
  const products = children.filter((c) => c.kind === "product");
  const firstClusters = paginateListing(clusters, 0, LISTING_PAGE_SIZE);
  const firstProducts = paginateListing(products, 0, LISTING_PAGE_SIZE);

  return (
    <div className="bg-paper">
      <header className="border-b border-line bg-paper-dim/50">
        <div className="mx-auto max-w-7xl px-5 pt-8 pb-12 sm:px-8 sm:pt-10 sm:pb-16 lg:px-12">
          <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: tree.name, href: `/${tree.slug}` }]} />
          <div className="mt-6 max-w-3xl">
            <p className="eyebrow text-clay-deep">Collection</p>
            <h1 className="font-display mt-3 text-[2.4rem] leading-[1.05] sm:text-5xl lg:text-6xl">{tree.name}</h1>
            {tree.description ? (
              <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-ink-soft sm:text-base">{tree.description}</p>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14 lg:px-12 lg:py-16">
        {children.length === 0 ? (
          <EmptyCollection treeName={tree.name} />
        ) : (
          <>
            {clusters.length > 0 ? (
              <section aria-label="Collections">
                <ListingHeading title="Explore" count={clusters.length} unit="collection" />
                <PagedListing
                  tree={tree.slug}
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
                <ListingHeading title={clusters.length > 0 ? "Pieces" : "Pieces in this collection"} count={products.length} unit="piece" />
                <PagedListing
                  tree={tree.slug}
                  kind="product"
                  initialItems={firstProducts.items}
                  total={products.length}
                  priorityCount={clusters.length === 0 ? 4 : 0}
                />
              </section>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
