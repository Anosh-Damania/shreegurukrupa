import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getDb } from "@/lib/db";
import { getShowcaseCardById } from "@/lib/repositories/content";
import { PageHeader } from "@/components/admin/ui";
import { CardForm } from "@/components/admin/card-form";
import { getMediaOptions, getNodeLinkOptions, getTreeOptions } from "@/app/admin/(protected)/admin-data";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: { params: Promise<{ cardId: string }> }) {
  const { cardId } = await params;
  if (!UUID_RE.test(cardId)) return { title: "Card" };
  const card = await getShowcaseCardById(getDb(), cardId);
  return { title: card ? `Edit ${card.title}` : "Card" };
}

export default async function EditCardPage({ params }: { params: Promise<{ cardId: string }> }) {
  const { cardId } = await params;
  if (!UUID_RE.test(cardId)) notFound();
  const card = await getShowcaseCardById(getDb(), cardId);
  if (!card) notFound();

  const [mediaOptions, treeOptions, nodeOptions] = await Promise.all([getMediaOptions(), getTreeOptions(), getNodeLinkOptions()]);

  // For node links the picker needs a tree. Fall back to the node's own tree if linkTreeId is empty.
  const effectiveTreeId = card.linkTreeId ?? nodeOptions.find((n) => n.id === card.linkNodeId)?.treeId ?? null;

  return (
    <div>
      <Link href="/admin/cards" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.8} />
        Home cards
      </Link>
      <PageHeader title={card.title} description="Edit how this card looks and where it leads." />
      <CardForm
        mode="edit"
        mediaOptions={mediaOptions}
        treeOptions={treeOptions}
        nodeOptions={nodeOptions}
        initial={{
          id: card.id,
          title: card.title,
          subtitle: card.subtitle,
          description: card.description,
          mediaId: card.mediaId,
          linkType: card.linkType,
          linkUrl: card.linkUrl,
          linkTreeId: effectiveTreeId,
          linkNodeId: card.linkNodeId,
          isPublished: card.isPublished,
        }}
      />
    </div>
  );
}
