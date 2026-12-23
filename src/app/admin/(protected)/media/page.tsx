import { getDb } from "@/lib/db";
import { listMedia } from "@/lib/repositories/media";
import { getMediaUsage } from "@/lib/services/media-service";
import { PageHeader, Panel } from "@/components/admin/ui";
import { MediaGrid, MediaUploadForm, type MediaRow } from "@/components/admin/media-library";

export const metadata = { title: "Media" };
export const dynamic = "force-dynamic";

export default async function MediaPage() {
  const db = getDb();
  const rows = await listMedia(db, 300);
  const usage = await Promise.all(rows.map((m) => getMediaUsage(m.id)));

  const items: MediaRow[] = rows.map((m, i) => ({
    id: m.id,
    filename: m.filename,
    altText: m.altText,
    width: m.width,
    height: m.height,
    sizeBytes: m.sizeBytes,
    createdAt: m.createdAt.toISOString(),
    usage: usage[i]?.total ?? 0,
  }));

  return (
    <div>
      <PageHeader
        title="Media"
        description="Upload images once and reuse them across collections, products, home cards and site settings. Every upload is automatically resized into WebP variants for fast mobile loading."
      />

      <div className="grid gap-6 lg:grid-cols-4">
        <div className="lg:col-span-1">
          <Panel title="Upload" description="New images appear at the start of the library.">
            <MediaUploadForm />
          </Panel>
          <div className="mt-4 rounded-lg border border-line bg-paper-dim/60 p-4 text-xs leading-relaxed text-ink-soft">
            <p className="font-semibold text-ink">Stored for you</p>
            <p className="mt-1.5">
              Each image is kept at 96, 320, 640, 960, 1280 and 1920 pixels wide (never upscaled) and served as WebP. Nothing leaves your own server.
            </p>
          </div>
        </div>

        <div className="lg:col-span-3">
          <Panel title={`Library (${items.length})`} description="Images still used somewhere cannot be deleted until you remove them from those pages.">
            {items.length === 0 ? (
              <div className="rounded-md border border-dashed border-line bg-paper px-5 py-12 text-center">
                <p className="font-display text-xl text-ink">No images yet</p>
                <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-muted">Upload your first image using the form to get started.</p>
              </div>
            ) : (
              <MediaGrid items={items} />
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
