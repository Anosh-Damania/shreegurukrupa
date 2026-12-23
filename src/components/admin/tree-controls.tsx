"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, Eye, EyeOff, FileText, FolderTree, GripVertical, Plus, Trash2 } from "lucide-react";
import {
  deleteTreeAction,
  reorderTreesAction,
  setNodePublishedAction,
  moveNodeAction,
  deleteNodeAction,
  reorderNodesAction,
} from "@/app/admin/actions";
import { Badge, Button } from "@/components/admin/ui";
import type { NodeWithChildren } from "@/lib/domain/tree";

/* -------------------------------------------------------------------------- */
/*  Collections overview controls                                              */
/* -------------------------------------------------------------------------- */

export function TreeOverviewList({
  trees,
}: {
  trees: Array<{
    id: string;
    name: string;
    slug: string;
    description: string;
    isPublished: boolean;
    clusters: number;
    products: number;
  }>;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= trees.length) return;
    const ids = trees.map((t) => t.id);
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    setError(null);
    startTransition(async () => {
      const res = await reorderTreesAction(ids);
      if (!res.ok) setError(res.error);
      router.refresh();
    });
  };

  return (
    <div>
      {error ? <p role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p> : null}
      <ul className="divide-y divide-line">
        {trees.map((tree, index) => (
          <li key={tree.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-paper-dim text-ink-soft">
                <FolderTree className="h-4 w-4" strokeWidth={1.6} />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <a href={`/admin/collections/${tree.id}`} className="text-sm font-semibold text-ink hover:text-clay-deep">
                    {tree.name}
                  </a>
                  <code className="rounded bg-paper-dim px-1.5 py-0.5 text-[11px] text-ink-muted">/{tree.slug}</code>
                  {tree.isPublished ? <Badge tone="success">Published</Badge> : <Badge tone="warning">Draft</Badge>}
                </div>
                <p className="mt-1 text-xs text-ink-muted">
                  {tree.clusters} cluster{tree.clusters === 1 ? "" : "s"} · {tree.products} product{tree.products === 1 ? "" : "s"}
                  {tree.description ? ` · ${tree.description}` : ""}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
              <Button type="button" variant="ghost" size="sm" onClick={() => move(index, -1)} disabled={pending || index === 0} aria-label={`Move ${tree.name} up`}>
                <ChevronUp className="h-4 w-4" strokeWidth={1.8} />
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => move(index, 1)} disabled={pending || index === trees.length - 1} aria-label={`Move ${tree.name} down`}>
                <ChevronDown className="h-4 w-4" strokeWidth={1.8} />
              </Button>
              <ConfirmButton
                label="Delete"
                confirmLabel="Delete collection?"
                onConfirm={() => deleteTreeAction(tree.id)}
                onDone={(ok) => {
                  if (ok) router.refresh();
                }}
                icon={<Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Confirm delete button                                                      */
/* -------------------------------------------------------------------------- */

export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  onDone,
  icon,
  variant = "ghost",
  ariaLabel,
}: {
  label: string;
  confirmLabel: string;
  onConfirm: () => Promise<{ ok: boolean; error?: string }>;
  onDone?: (ok: boolean) => void;
  icon?: React.ReactNode;
  variant?: "ghost" | "danger" | "secondary";
  /** Accessible name for icon-only buttons (when `label` is empty). */
  ariaLabel?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <>
        <Button
          type="button"
          variant={variant}
          size="sm"
          aria-label={ariaLabel ?? (label || undefined)}
          title={ariaLabel ?? undefined}
          onClick={() => {
            setError(null);
            setConfirming(true);
          }}
          className={variant === "ghost" ? "text-ink-muted hover:text-red-700" : undefined}
        >
          {icon}
          {label}
        </Button>
        {error ? <span role="alert" className="text-xs text-red-700">{error}</span> : null}
      </>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Button
        type="button"
        variant="danger"
        size="sm"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await onConfirm();
            if (!res.ok) {
              setError(res.error ?? "Could not complete the action");
              onDone?.(false);
              return;
            }
            setConfirming(false);
            onDone?.(true);
          })
        }
      >
        {confirmLabel}
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={pending}>
        Cancel
      </Button>
      {error ? <span role="alert" className="w-full text-xs text-red-700">{error}</span> : null}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  Node tree view                                                             */
/* -------------------------------------------------------------------------- */

export interface AdminNode extends NodeWithChildren {
  path: string;
  productCount: number;
  childCount: number;
  children: AdminNode[];
}

/**
 * Recursive, read-only hierarchy for the collection page. Each row links to the edit
 * form and exposes quick publish/unpublish, sibling reordering, move and delete.
 */
export function NodeTreeView({ treeId, forest }: { treeId: string; forest: AdminNode[] }) {
  return (
    <>
      {forest.length === 0 ? (
        <div className="rounded-md border border-dashed border-line bg-paper px-5 py-10 text-center">
          <p className="font-display text-xl text-ink">This collection is empty</p>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-muted">
            Add your first cluster (a category) or product. Clusters can contain more clusters and products to any depth.
          </p>
        </div>
      ) : (
        <ul className="space-y-1">
          {forest.map((node) => (
            <NodeTreeRow key={node.id} treeId={treeId} node={node} siblings={forest} depth={0} />
          ))}
        </ul>
      )}
    </>
  );
}

function NodeTreeRow({
  treeId,
  node,
  siblings,
  depth,
}: {
  treeId: string;
  node: AdminNode;
  siblings: AdminNode[];
  depth: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(true);
  const index = siblings.findIndex((s) => s.id === node.id);
  const hasChildren = node.children.length > 0;

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => {
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(res.error ?? "Something went wrong");
        return;
      }
      after?.();
      router.refresh();
    });
  };

  const moveSibling = (delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= siblings.length) return;
    const ids = siblings.map((s) => s.id);
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    run(() => reorderNodesAction(treeId, node.parentId, ids));
  };

  return (
    <li>
      <div
        className={`group flex flex-col gap-2 rounded-md border bg-white px-3 py-2.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
          node.isPublished ? "border-line" : "border-dashed border-line bg-paper/60"
        }`}
        style={{ marginLeft: depth * 20 }}
      >
        <div className="flex min-w-0 items-center gap-2">
          {hasChildren ? (
            <button type="button" onClick={() => setOpen((v) => !v)} aria-label={open ? "Collapse children" : "Expand children"} aria-expanded={open} className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-muted hover:bg-paper-dim">
              <ChevronDown className={`h-4 w-4 transition-transform ${open ? "" : "-rotate-90"}`} strokeWidth={1.8} />
            </button>
          ) : (
            <span className="h-6 w-6 shrink-0" aria-hidden />
          )}
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded ${node.kind === "cluster" ? "bg-ink text-paper" : "bg-paper-dim text-ink-soft"}`}>
            {node.kind === "cluster" ? <FolderTree className="h-3.5 w-3.5" strokeWidth={1.7} /> : <FileText className="h-3.5 w-3.5" strokeWidth={1.7} />}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <a href={`/admin/collections/node/${node.id}`} className={`truncate text-sm font-medium hover:text-clay-deep ${node.isPublished ? "text-ink" : "text-ink-muted"}`}>
                {node.name}
              </a>
              <span className="text-[11px] text-ink-muted capitalize">{node.kind}</span>
              {!node.isPublished ? <Badge tone="warning">Draft</Badge> : null}
              {node.isFeatured && node.kind === "product" ? <Badge tone="clay">Featured</Badge> : null}
            </div>
            <p className="truncate text-[11px] text-ink-muted">
              /{node.path}
              {node.kind === "cluster" ? ` · ${node.childCount} item${node.childCount === 1 ? "" : "s"}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-0.5 pl-8 sm:shrink-0 sm:pl-0">
          <Button type="button" variant="ghost" size="sm" onClick={() => moveSibling(-1)} disabled={pending || index === 0} aria-label={`Move ${node.name} up`} title="Move up">
            <ChevronUp className="h-4 w-4" strokeWidth={1.8} />
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => moveSibling(1)} disabled={pending || index === siblings.length - 1} aria-label={`Move ${node.name} down`} title="Move down">
            <ChevronDown className="h-4 w-4" strokeWidth={1.8} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => run(() => setNodePublishedAction(node.id, !node.isPublished))}
            aria-label={node.isPublished ? `Unpublish ${node.name}` : `Publish ${node.name}`}
            title={node.isPublished ? "Unpublish (hides it and its children)" : "Publish"}
          >
            {node.isPublished ? <Eye className="h-4 w-4" strokeWidth={1.7} /> : <EyeOff className="h-4 w-4" strokeWidth={1.7} />}
          </Button>
          <a
            href={`/admin/collections/node/new?treeId=${treeId}&parentId=${node.kind === "cluster" ? node.id : (node.parentId ?? "")}`}
            className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-ink-soft hover:bg-paper-dim hover:text-ink"
            title={node.kind === "cluster" ? "Add a child to this cluster" : `Add a sibling`}
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.8} />
            {node.kind === "cluster" ? "Child" : "Sibling"}
          </a>
          <ConfirmButton
            label=""
            ariaLabel={`Delete ${node.name}`}
            icon={<Trash2 className="h-4 w-4" strokeWidth={1.7} />}
            confirmLabel={hasChildren ? `Delete ${node.name} + subtree?` : `Delete ${node.name}?`}
            onConfirm={() => deleteNodeAction(node.id)}
            onDone={(ok) => {
              if (ok) router.refresh();
            }}
          />
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-1 text-xs text-red-700" style={{ marginLeft: depth * 20 + 8 }}>
          {error}
        </p>
      ) : null}
      {hasChildren && open ? (
        <ul className="mt-1 space-y-1">
          {node.children.map((child) => (
            <NodeTreeRow key={child.id} treeId={treeId} node={child} siblings={node.children} depth={depth + 1} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/* -------------------------------------------------------------------------- */
/*  Move a node to another parent (inline select)                              */
/* -------------------------------------------------------------------------- */

export function MoveNodeButton({
  nodeId,
  parentOptions,
}: {
  nodeId: string;
  parentOptions: Array<{ id: string | null; label: string }>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <GripVertical className="h-3.5 w-3.5" strokeWidth={1.8} />
        Move…
      </Button>
    );
  }

  return (
    <div className="flex w-full flex-wrap items-end gap-2 rounded-md border border-line bg-paper p-3">
      <label className="min-w-[200px] flex-1 text-xs font-semibold tracking-wide text-ink-soft uppercase">
        New parent
        <select
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          className="mt-1.5 block h-10 w-full rounded-md border border-line bg-white px-3 text-sm font-normal tracking-normal text-ink normal-case focus:border-ink focus:outline-none"
        >
          <option value="">— Top level of the collection —</option>
          {parentOptions.map((o) => (
            <option key={o.id ?? "root"} value={o.id ?? ""}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <Button
        type="button"
        size="sm"
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const res = await moveNodeAction(nodeId, target === "" ? null : target);
            if (!res.ok) {
              setError(res.error);
              return;
            }
            setOpen(false);
            router.refresh();
          });
        }}
      >
        Move here
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)} disabled={pending}>
        Cancel
      </Button>
      {error ? <p role="alert" className="w-full text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
