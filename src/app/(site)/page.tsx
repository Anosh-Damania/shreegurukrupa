import { getHomeData } from "@/lib/services/catalog-service";
import {
  CollectionsOverview,
  FeaturedProducts,
  Hero,
  ShowcaseSection,
  StorySection,
  ValueRibbon,
  VisitSection,
} from "@/components/public/home-sections";

/**
 * The home page reads the cached public snapshot, but renders on demand so that every
 * request (including after a CMS edit + `revalidatePublic()`) sees the fresh snapshot.
 * A build-time prerender would freeze the home page until the first revalidation.
 * The snapshot itself is cached with `unstable_cache`, so the database is still hit at
 * most once per hour (or per edit) — "dynamic" here is cheap.
 */
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const data = await getHomeData();

  return (
    <>
      <Hero data={data} />
      <ValueRibbon points={data.settings.storyPoints} />
      <ShowcaseSection cards={data.cards} />
      <FeaturedProducts products={data.featuredProducts} />
      <CollectionsOverview trees={data.trees} />
      <StorySection data={data} />
      <VisitSection settings={data.settings} />
    </>
  );
}
