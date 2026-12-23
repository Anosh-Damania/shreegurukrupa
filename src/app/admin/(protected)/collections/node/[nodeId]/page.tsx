import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getDb } from "@/lib/db";
import { getNodeById, getProductProfile, listNodeMedia } from "@/lib/repositories/nodes";
import { getTreeById } from "@/lib/repositories/trees";
import { listNodesByTree } from "@/lib/repositories/nodes";
import {
  ancestorsOf,
  buildTree,
  collectSubtreeIds,
  flattenTree,
  type NodeWithChildren,
} from "@/lib/domain/tree";
import { formatSpecificationsText } from "@/lib/domain/text";
import { PageHeader } from "@/components/admin/ui";
import { NodeForm, type ParentOption } from "@/components/admin/node-form";
import { getMediaOptions } from "@/app/admin/(protected)/admin-data";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: { params: Promise<{ nodeId: string }> }) {
  const { nodeId } = await params;
  if (!UUID_RE.test(nodeId)) return { title: "Page" };
  const node = await getNodeById(getDb(), nodeId);
  return { title: node ? `Edit ${node.name}` : "Page" };
}

/** Depth-first flatten that keeps tree order for the parent selector. */
function orderedParents(forest: NodeWithChildren[]): NodeWithChildren[] {
  return flattenTree(forest).filter((n) => n.kind === "cluster");
}

export default async function EditNodePage({ params }: { params: Promise<{ nodeId: string }> }) {
  const { nodeId } = await params;
  if (!UUID_RE.test(nodeId)) notFound();
  const db = getDb();
  const node = await getNodeById(db, nodeId);
  if (!node) notFound();

  const tree = await getTreeById(db, node.treeId);
  if (!tree) notFound();

  const [profile, gallery, flat, mediaOptions] = await Promise.all([
    getProductProfile(db, node.id),
    listNodeMedia(db, node.id),
    listNodesByTree(db, tree.id),
    getMediaOptions(),
  ]);

  // A node cannot be moved under itself or any of its descendants.
  const forbidden = new Set(collectSubtreeIds(flat, node.id));
  const forest = buildTree(flat);
  const parentOptions: ParentOption[] = orderedParents(forest)
    .filter((n) => !forbidden.has(n.id))
    .map((n) => ({ id: n.id, label: `${"— ".repeat(Math.max(0, n.depth - 1))}${n.name}`, depth: n.depth }));

  const ancestors = ancestorsOf(forest, node.id);
  const livePath = `/${tree.slug}/${[...ancestors.map((a) => a.slug), node.slug].join("/")}`;
  const publicHref = tree.isPublished && node.isPublished ? livePath : null;

  return (
    <div>
      <Link href={`/admin/collections/${tree.id}`} className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.8} />
        {tree.name}
      </Link>
      <PageHeader
        title={node.name}
        description={`${node.kind === "cluster" ? "Cluster" : "Product"} in ${tree.name} · live at ${livePath}`}
      />
      <NodeForm
        mode="edit"
        treeName={tree.name}
        treeSlug={tree.slug}
        parentOptions={parentOptions}
        mediaOptions={mediaOptions}
        publicHref={publicHref}
        initial={{
          id: node.id,
          treeId: node.treeId,
          parentId: node.parentId,
          kind: node.kind,
          name: node.name,
          slug: node.slug,
          description: node.description,
          isPublished: node.isPublished,
          isFeatured: node.isFeatured,
          coverMediaId: node.coverMediaId,
          sku: profile?.sku ?? "",
          priceDisplay: profile?.priceDisplay ?? "",
          specificationsText: formatSpecificationsText(profile?.specifications ?? {}),
          galleryMediaIds: gallery.map((g) => g.media.id),
        }}
      />
    </div>
  );
}
