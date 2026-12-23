import type { MetadataRoute } from "next";
import { listPublicPaths } from "@/lib/services/catalog-service";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  let paths: string[] = ["/"];
  try {
    paths = await listPublicPaths();
  } catch {
    // Sitemap still returns the home page if the database is unavailable.
  }
  const now = new Date();
  return paths.map((path) => ({
    url: `${base}${path === "/" ? "" : path}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: path === "/" ? 1 : 0.6,
  }));
}
