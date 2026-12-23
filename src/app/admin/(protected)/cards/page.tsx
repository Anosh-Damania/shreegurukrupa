import Link from "next/link";
import { Plus } from "lucide-react";
import { getDb } from "@/lib/db";
import { listShowcaseCards } from "@/lib/repositories/content";
import { getPublicSnapshot, resolveCardHref } from "@/lib/services/catalog-service";
import { PageHeader, Panel } from "@/components/admin/ui";
import { CardList, type CardRow } from "@/components/admin/card-list";

export const metadata = { title: "Home cards" };
export const dynamic = "force-dynamic";

export default async function CardsPage() {
  const db = getDb();
  const cards = await listShowcaseCards(db);

  // Resolve public hrefs against the live snapshot so broken links are visible in the list.
  let snapshot: Awaited<ReturnType<typeof getPublicSnapshot>> | null = null;
  try {
    snapshot = await getPublicSnapshot();
  } catch {
    snapshot = null;
  }

  const rows: CardRow[] = cards.map((card) => {
    const cachedCard = { ...card, createdAt: card.createdAt.toISOString(), updatedAt: card.updatedAt.toISOString() };
    const href = snapshot ? resolveCardHref(cachedCard as unknown as Parameters<typeof resolveCardHref>[0], snapshot) : null;
    let linkLabel = "No link";
    if (card.linkType === "tree") linkLabel = "Links to a collection";
    else if (card.linkType === "node") linkLabel = "Links to a page";
    else if (card.linkType === "url") linkLabel = "Custom URL";
    if (card.linkType !== "none" && !href) linkLabel = `${linkLabel} (currently unavailable)`;
    const m = card.mediaId ? snapshot?.media.find((x) => x.id === card.mediaId) : undefined;
    return {
      id: card.id,
      title: card.title,
      subtitle: card.subtitle,
      mediaUrl: m ? `/media/${m.id}/w/320` : null,
      mediaAlt: m?.altText || m?.filename || "",
      linkLabel,
      linkHref: href,
      isPublished: card.isPublished,
    };
  });

  return (
    <div>
      <PageHeader
        title="Home cards"
        description="Showcase cards displayed on the home page. Change their order to change how visitors see them."
        actions={
          <Link href="/admin/cards/new" className="inline-flex h-10 items-center gap-2 rounded-md bg-ink px-4 text-sm font-medium text-paper transition-colors hover:bg-clay-deep">
            <Plus className="h-4 w-4" strokeWidth={1.8} />
            New card
          </Link>
        }
      />
      {rows.length === 0 ? (
        <Panel>
          <div className="rounded-md border border-dashed border-line bg-paper px-5 py-12 text-center">
            <p className="font-display text-xl text-ink">No cards yet</p>
            <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-muted">Cards are the large image links on the home page that lead visitors into collections and featured pages.</p>
            <Link href="/admin/cards/new" className="mt-5 inline-flex h-10 items-center gap-2 rounded-md bg-ink px-4 text-sm font-medium text-paper hover:bg-clay-deep">
              <Plus className="h-4 w-4" strokeWidth={1.8} />
              Create your first card
            </Link>
          </div>
        </Panel>
      ) : (
        <CardList cards={rows} />
      )}
    </div>
  );
}
