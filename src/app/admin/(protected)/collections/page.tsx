import Link from "next/link";
import { Plus } from "lucide-react";
import { getDb } from "@/lib/db";
import { listTrees } from "@/lib/repositories/trees";
import { listNodesByTree } from "@/lib/repositories/nodes";
import { PageHeader, Panel } from "@/components/admin/ui";
import { CreateTreeForm } from "@/components/admin/tree-form";
import { TreeOverviewList } from "@/components/admin/tree-controls";

export const metadata = { title: "Collections" };
export const dynamic = "force-dynamic";

export default async function CollectionsPage() {
  const db = getDb();
  const trees = await listTrees(db);
  const counts = new Map<string, { clusters: number; products: number }>();
  for (const tree of trees) {
    const flat = await listNodesByTree(db, tree.id);
    counts.set(tree.id, {
      clusters: flat.filter((n) => n.kind === "cluster").length,
      products: flat.filter((n) => n.kind === "product").length,
    });
  }

  return (
    <div>
      <PageHeader
        title="Collections"
        description="A collection is a tree of pages. Clusters group things together; products are the leaves. Create as many trees as you need and nest them to any depth."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Panel title={`Your collections (${trees.length})`} description="The order here is the order shown in the website navigation.">
            {trees.length === 0 ? (
              <p className="rounded-md border border-dashed border-line bg-paper px-4 py-8 text-center text-sm text-ink-muted">
                No collections yet. Use the form to create your first one.
              </p>
            ) : (
              <TreeOverviewList
                trees={trees.map((t) => ({
                  id: t.id,
                  name: t.name,
                  slug: t.slug,
                  description: t.description,
                  isPublished: t.isPublished,
                  clusters: counts.get(t.id)?.clusters ?? 0,
                  products: counts.get(t.id)?.products ?? 0,
                }))}
              />
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="New collection">
            <CreateTreeForm />
          </Panel>
          <div className="rounded-lg border border-line bg-paper-dim/60 p-5 text-sm leading-relaxed text-ink-soft">
            <p className="flex items-center gap-2 font-semibold text-ink">
              <Plus className="h-4 w-4" strokeWidth={1.8} /> How the tree works
            </p>
            <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs">
              <li>Non-leaf pages are <strong>clusters</strong> (e.g. “Banarasi”).</li>
              <li>Leaf pages are <strong>products</strong> (e.g. “Kashi Brocade Bridal Saree”).</li>
              <li>Clicking a page on the website opens its children on another page.</li>
              <li>Clusters can contain clusters and products in any mix, to any depth.</li>
            </ul>
          </div>
        </div>
      </div>

      {trees.length > 0 ? (
        <p className="mt-6 text-xs text-ink-muted">
          Looking for a page? <Link href="/admin/collections" className="font-semibold text-clay-deep hover:underline">Open a collection</Link> to see its tree.
        </p>
      ) : null}
    </div>
  );
}
