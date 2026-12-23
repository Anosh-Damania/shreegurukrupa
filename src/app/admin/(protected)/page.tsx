import Link from "next/link";
import { ArrowUpRight, FolderTree, Images, PanelsTopLeft, Plus, Settings, Users } from "lucide-react";
import { getDb } from "@/lib/db";
import { media, nodes, users, showcaseCards } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/guard";
import { listTrees } from "@/lib/repositories/trees";
import { listNodesByTree } from "@/lib/repositories/nodes";
import { listMedia } from "@/lib/repositories/media";
import { getSettings } from "@/lib/repositories/content";
import { Badge, PageHeader, Panel } from "@/components/admin/ui";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const db = getDb();
  const [user, treeRows, nodeRows, mediaRows, cardRows, settingsRow, userRows] = await Promise.all([
    getCurrentUser(),
    listTrees(db),
    db.select({ id: nodes.id, kind: nodes.kind, isPublished: nodes.isPublished }).from(nodes),
    listMedia(db, 6),
    db.select({ id: showcaseCards.id }).from(showcaseCards),
    getSettings(db),
    db.select({ id: users.id }).from(users),
  ]);

  // Counts per tree for the overview cards.
  const perTree = await Promise.all(
    treeRows.map(async (tree) => {
      const flat = await listNodesByTree(db, tree.id);
      return { tree, products: flat.filter((n) => n.kind === "product").length, clusters: flat.filter((n) => n.kind === "cluster").length };
    }),
  );

  const clusters = nodeRows.filter((n) => n.kind === "cluster").length;
  const products = nodeRows.filter((n) => n.kind === "product").length;
  const drafts = nodeRows.filter((n) => !n.isPublished).length;
  const mediaCount = (await db.select({ id: media.id }).from(media)).length;

  const stats = [
    { label: "Collections", value: treeRows.length, href: "/admin/collections", icon: FolderTree },
    { label: "Pages in catalogue", value: nodeRows.length, href: "/admin/collections", icon: FolderTree, hint: `${clusters} clusters · ${products} products` },
    { label: "Home cards", value: cardRows.length, href: "/admin/cards", icon: PanelsTopLeft },
    { label: "Images", value: mediaCount, href: "/admin/media", icon: Images },
  ];

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${user?.name.split(" ")[0] ?? "there"}`}
        description="Everything on the public showcase is managed from here. Changes go live as soon as you save."
        actions={
          <>
            <Link
              href="/admin/collections"
              className="inline-flex h-10 items-center gap-2 rounded-md bg-ink px-4 text-sm font-medium text-paper transition-colors hover:bg-clay-deep"
            >
              <Plus className="h-4 w-4" strokeWidth={1.8} />
              New page
            </Link>
            <Link
              href="/"
              target="_blank"
              className="inline-flex h-10 items-center gap-2 rounded-md border border-line bg-white px-4 text-sm font-medium text-ink transition-colors hover:border-ink/40"
            >
              View website
              <ArrowUpRight className="h-4 w-4" strokeWidth={1.8} />
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, href, icon: Icon, hint }) => (
          <Link key={label} href={href} className="group rounded-lg border border-line bg-white p-5 transition-shadow hover:shadow-card">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wide text-ink-muted uppercase">{label}</span>
              <Icon className="h-4 w-4 text-ink-muted transition-colors group-hover:text-clay" strokeWidth={1.6} />
            </div>
            <p className="mt-3 font-display text-4xl leading-none text-ink">{value}</p>
            {hint ? <p className="mt-2 text-xs text-ink-muted">{hint}</p> : null}
          </Link>
        ))}
      </div>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-3">
        <Panel title="Collections" description="Each collection is its own tree of clusters and products." className="lg:col-span-2">
          {perTree.length === 0 ? (
            <p className="rounded-md border border-dashed border-line bg-paper px-4 py-8 text-center text-sm text-ink-muted">
              No collections yet. Create your first one to start building the catalogue.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {perTree.map(({ tree, products: p, clusters: c }) => (
                <li key={tree.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/admin/collections/${tree.id}`} className="text-sm font-semibold text-ink hover:text-clay-deep">
                        {tree.name}
                      </Link>
                      <code className="rounded bg-paper-dim px-1.5 py-0.5 text-[11px] text-ink-muted">/{tree.slug}</code>
                      {tree.isPublished ? <Badge tone="success">Published</Badge> : <Badge tone="warning">Draft</Badge>}
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">
                      {c} cluster{c === 1 ? "" : "s"} · {p} product{p === 1 ? "" : "s"}
                      {tree.description ? ` · ${tree.description}` : ""}
                    </p>
                  </div>
                  <Link href={`/admin/collections/${tree.id}`} className="text-xs font-semibold text-clay-deep hover:underline">
                    Open tree →
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5">
            <Link href="/admin/collections" className="text-xs font-semibold text-clay-deep hover:underline">
              Manage collections →
            </Link>
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel title="At a glance">
            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-muted">Unpublished pages</dt>
                <dd className="font-semibold text-ink">{drafts}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-muted">Home cards</dt>
                <dd className="font-semibold text-ink">{cardRows.length}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-muted">CMS users</dt>
                <dd className="font-semibold text-ink">{userRows.length}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-muted">Hero headline</dt>
                <dd className="max-w-[60%] truncate text-right font-medium text-ink" title={settingsRow?.heroTitle ?? ""}>
                  {settingsRow?.heroTitle || <span className="text-ink-muted">Not set</span>}
                </dd>
              </div>
            </dl>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/admin/settings" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-white px-3 text-xs font-medium text-ink hover:border-ink/40">
                <Settings className="h-3.5 w-3.5" strokeWidth={1.7} /> Site settings
              </Link>
              <Link href="/admin/cards" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-white px-3 text-xs font-medium text-ink hover:border-ink/40">
                <PanelsTopLeft className="h-3.5 w-3.5" strokeWidth={1.7} /> Home cards
              </Link>
              {user?.role === "admin" ? (
                <Link href="/admin/users" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-white px-3 text-xs font-medium text-ink hover:border-ink/40">
                  <Users className="h-3.5 w-3.5" strokeWidth={1.7} /> Users
                </Link>
              ) : null}
            </div>
          </Panel>

          <Panel title="Recent images">
            {mediaRows.length === 0 ? (
              <p className="text-sm text-ink-muted">No images uploaded yet.</p>
            ) : (
              <ul className="grid grid-cols-3 gap-2">
                {mediaRows.map((m) => (
                  <li key={m.id} className="relative aspect-square overflow-hidden rounded bg-paper-dim">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/media/${m.id}/w/320`} alt={m.altText || m.filename} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4">
              <Link href="/admin/media" className="text-xs font-semibold text-clay-deep hover:underline">
                Open media library →
              </Link>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
