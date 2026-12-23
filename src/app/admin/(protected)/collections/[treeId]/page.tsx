import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Plus } from "lucide-react";
import { getDb } from "@/lib/db";
import { getTreeById } from "@/lib/repositories/trees";
import { listNodesByTree } from "@/lib/repositories/nodes";
import { buildTree, type NodeWithChildren } from "@/lib/domain/tree";
import { PageHeader, Panel } from "@/components/admin/ui";
import { EditTreeForm } from "@/components/admin/tree-form";
import { NodeTreeView, type AdminNode } from "@/components/admin/tree-controls";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toAdminForest(forest: NodeWithChildren[], parentSegments: string[]): AdminNode[] {
  return forest.map((node) => {
    const path = [...parentSegments, node.slug].join("/");
    const children = toAdminForest(node.children, [...parentSegments, node.slug]);
    return { ...node, path, children, childCount: node.children.length, productCount: children.reduce((n, c) => n + c.productCount, 0) };
  });
}

export async function generateMetadata({ params }: { params: Promise<{ treeId: string }> }) {
  const { treeId } = await params;
  if (!UUID_RE.test(treeId)) return { title: "Collection" };
  const tree = await getTreeById(getDb(), treeId);
  return { title: tree ? `${tree.name} · Collections` : "Collection" };
}

export default async function CollectionDetailPage({ params }: { params: Promise<{ treeId: string }> }) {
  const { treeId } = await params;
  if (!UUID_RE.test(treeId)) notFound();
  const db = getDb();
  const tree = await getTreeById(db, treeId);
  if (!tree) notFound();

  const flat = await listNodesByTree(db, tree.id);
  const forest = toAdminForest(buildTree(flat), []);
  const clusters = flat.filter((n) => n.kind === "cluster").length;
  const products = flat.filter((n) => n.kind === "product").length;

  return (
    <div>
      <Link href="/admin/collections" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.8} />
        All collections
      </Link>

      <PageHeader
        title={tree.name}
        description={`/${tree.slug} · ${clusters} cluster${clusters === 1 ? "" : "s"} · ${products} product${products === 1 ? "" : "s"}`}
        actions={
          <>
            <Link
              href={`/admin/collections/node/new?treeId=${tree.id}`}
              className="inline-flex h-10 items-center gap-2 rounded-md bg-ink px-4 text-sm font-medium text-paper transition-colors hover:bg-clay-deep"
            >
              <Plus className="h-4 w-4" strokeWidth={1.8} />
              Add page
            </Link>
            {tree.isPublished ? (
              <Link
                href={`/${tree.slug}`}
                target="_blank"
                className="inline-flex h-10 items-center gap-2 rounded-md border border-line bg-white px-4 text-sm font-medium text-ink transition-colors hover:border-ink/40"
              >
                View live
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.8} />
              </Link>
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Panel
            title="Tree"
            description="Click a page name to edit it. Use the arrows to reorder, the eye to publish or hide, and the plus to add a child or sibling."
          >
            <NodeTreeView treeId={tree.id} forest={forest} />
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Collection settings">
            <EditTreeForm
              treeId={tree.id}
              initial={{ name: tree.name, slug: tree.slug, description: tree.description, isPublished: tree.isPublished }}
            />
          </Panel>
          <div className="rounded-lg border border-line bg-paper-dim/60 p-5 text-xs leading-relaxed text-ink-soft">
            <p className="font-semibold text-ink">Tips</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-4">
              <li>Hiding a cluster hides every page below it on the website, but keeps them here.</li>
              <li>Moving or renaming a page automatically keeps old links working with a redirect.</li>
              <li>Products can be marked <strong>Featured</strong> to appear in the home page selection.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
