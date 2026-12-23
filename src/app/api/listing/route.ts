import { NextResponse, type NextRequest } from "next/server";
import {
  LISTING_PAGE_SIZE,
  MAX_LISTING_OFFSET,
  MAX_LISTING_PAGE_SIZE,
  MIN_LISTING_PAGE_SIZE,
  clampInt,
} from "@/lib/domain/listing";
import { getListingPage } from "@/lib/services/catalog-service";

/**
 * Incremental listing endpoint: `GET /api/listing?tree=<slug>&path=<a/b>&kind=product&offset=<n>&limit=<n>`.
 *
 * Returns `{ items, total, nextOffset }` for a published tree or cluster, using the same
 * cached public snapshot as the server-rendered first page. Unknown trees/paths, hidden
 * subtrees and product pages return 404, so unpublished content can never be paged into.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const params = request.nextUrl.searchParams;
  const tree = (params.get("tree") ?? "").trim().slice(0, 120);
  const rawPath = params.get("path") ?? "";
  const segments = rawPath
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean);
  const rawKind = params.get("kind");
  const kind = rawKind === "cluster" || rawKind === "product" ? rawKind : undefined;

  if (
    !tree ||
    (rawKind !== null && kind === undefined) ||
    segments.length > 32 ||
    segments.some((s) => s.length > 120 || s === "." || s === ".." || s.includes("\\"))
  ) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const offset = clampInt(params.get("offset"), 0, MAX_LISTING_OFFSET, 0);
  const limit = clampInt(params.get("limit"), MIN_LISTING_PAGE_SIZE, MAX_LISTING_PAGE_SIZE, LISTING_PAGE_SIZE);

  try {
    const page = await getListingPage(tree, segments, offset, limit, kind);
    if (!page) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(page, {
      headers: {
        // Responses reflect the current cached snapshot; browsers revalidate so a CMS edit
        // is picked up on the next page load rather than after a stale private cache.
        "Cache-Control": "public, max-age=0, must-revalidate",
      },
    });
  } catch {
    return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  }
}
