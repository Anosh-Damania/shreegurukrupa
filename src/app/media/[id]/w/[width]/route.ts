import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { getMediaById, getVariant, listVariantWidths } from "@/lib/repositories/media";
import { pickVariantWidth } from "@/lib/domain/image";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Serve a stored image variant, e.g. `/media/<uuid>/w/640`.
 *
 * - The width parameter is a hint: the closest stored variant at or above it is returned,
 *   so editing a URL can never trigger an arbitrary resize (no resize DoS).
 * - Responses are immutable because a media id's bytes never change; a new upload gets a
 *   new id. Caching headers let cheap hosts survive traffic spikes without a CDN.
 */
export async function GET(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string; width: string }> },
): Promise<NextResponse> {
  const { id, width: widthParam } = await ctx.params;
  if (!UUID_RE.test(id)) {
    return new NextResponse("Not found", { status: 404 });
  }
  const requested = Number.parseInt(widthParam, 10);
  if (!Number.isFinite(requested) || requested <= 0 || requested > 4096) {
    return new NextResponse("Bad request", { status: 400 });
  }

  try {
    const db = getDb();
    const media = await getMediaById(db, id);
    if (!media) return new NextResponse("Not found", { status: 404 });
    const widths = await listVariantWidths(db, id);
    const pick = pickVariantWidth(widths, requested);
    if (pick === null) return new NextResponse("Not found", { status: 404 });
    const variant = await getVariant(db, id, pick, "webp");
    if (!variant) return new NextResponse("Not found", { status: 404 });

    return new NextResponse(new Uint8Array(variant.bytes), {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(variant.bytes.length),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        // Uploaded images are user-generated content: never let the browser sniff a type
        // or let a direct visit to the image URL run anything (defence in depth on top of
        // the fact that every stored variant is re-encoded to WebP by sharp).
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Content-Disposition": "inline",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
