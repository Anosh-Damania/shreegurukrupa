import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getDb } from "@/lib/db";
import { getTreeById } from "@/lib/repositories/trees";
import { listNodesByTree } from "@/lib/repositories/nodes";
import { buildTree, flattenTree } from "@/lib/domain/tree";
import { PageHeader } from "@/components/admin/ui";
import { NodeForm, type ParentOption } from "@/components/admin/node-form";
import { getMediaOptions } from "@/app/admin/(protected)/admin-data";

export const metadata = { title: "New page" };
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function NewNodePage({
  searchParams,
}: {
  searchParams: Promise<{ treeId?: string; parentId?: string; kind?: string }>;
}) {
  const { treeId, parentId, kind } = await searchParams;
  if (!treeId || !UUID_RE.test(treeId)) notFound();
  const db = getDb();
  const tree = await getTreeById(db, treeId);
  if (!tree) notFound();

  const flat = await listNodesByTree(db, tree.id);
  const forest = buildTree(flat);
  const parentOptions: ParentOption[] = flattenTree(forest)
    .filter((n) => n.kind === "cluster")
    .map((n) => ({ id: n.id, label: `${"— ".repeat(Math.max(0, n.depth - 1))}${n.name}`, depth: n.depth }));

  // Validate the preselected parent: must be a cluster in this tree.
  const preselectedParent = parentId && parentOptions.some((p) => p.id === parentId) ? parentId : null;
  const initialKind = preselectedParent ? (kind === "product" ? "product" : "cluster") : kind === "cluster" ? "cluster" : "product";
  const mediaOptions = await getMediaOptions();

  return (
    <div>
      <Link href={`/admin/collections/${tree.id}`} className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.8} />
        {tree.name}
      </Link>
      <PageHeader
        title="New page"
        description={`Add a cluster or product to ${tree.name}. Nest it under any existing cluster, or leave it at the top level.`}
      />
      <NodeForm
        mode="create"
        treeName={tree.name}
        treeSlug={tree.slug}
        parentOptions={parentOptions}
        mediaOptions={mediaOptions}
        initial={{
          treeId: tree.id,
          parentId: preselectedParent,
          kind: initialKind,
          name: "",
          slug: "",
          description: "",
          isPublished: true,
          isFeatured: false,
          coverMediaId: null,
          sku: "",
          priceDisplay: "",
          specificationsText: "",
          galleryMediaIds: [],
        }}
      />
    </div>
  );
}
