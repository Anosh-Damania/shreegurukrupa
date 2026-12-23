"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ExternalLink, Info, Trash2 } from "lucide-react";
import { createNodeAction, updateNodeAction, deleteNodeAction, type CreateState } from "@/app/admin/actions";
import { AdminForm, Alert, Button, Checkbox, Field, Panel, Select, SubmitButton, TextArea, TextInput } from "@/components/admin/ui";
import { GalleryPicker, MediaPicker } from "@/components/admin/media-picker";
import type { MediaOption } from "@/lib/domain/media-option";
import type { ActionResult } from "@/lib/actions";

export interface ParentOption {
  id: string;
  label: string;
  depth: number;
}

export interface NodeFormInitial {
  id?: string;
  treeId: string;
  parentId: string | null;
  kind: "cluster" | "product";
  name: string;
  slug: string;
  description: string;
  isPublished: boolean;
  isFeatured: boolean;
  coverMediaId: string | null;
  sku: string;
  priceDisplay: string;
  specificationsText: string;
  galleryMediaIds: string[];
}

export function NodeForm({
  mode,
  treeName,
  treeSlug,
  parentOptions,
  mediaOptions,
  initial,
  publicHref,
}: {
  mode: "create" | "edit";
  treeName: string;
  treeSlug: string;
  parentOptions: ParentOption[];
  mediaOptions: MediaOption[];
  initial: NodeFormInitial;
  /** Current live URL path (edit mode, published trees only). */
  publicHref?: string | null;
}) {
  const router = useRouter();
  const boundCreate = useMemo(() => createNodeAction, []);
  const boundUpdate = useMemo(
    () => (initial.id ? updateNodeAction.bind(null, initial.id) : null),
    [initial.id],
  );

  const [createState, createFormAction] = useActionState<CreateState, FormData>(boundCreate, null);
  const [updateState, updateFormAction] = useActionState<ActionResult | null, FormData>(
    boundUpdate ?? (async () => ({ ok: false as const, error: "Missing page id" })),
    null,
  );
  const state = mode === "create" ? createState : updateState;
  const formAction = mode === "create" ? createFormAction : updateFormAction;
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  const [kind, setKind] = useState<"cluster" | "product">(initial.kind);
  const [parentId, setParentId] = useState<string>(initial.parentId ?? "");
  const [coverId, setCoverId] = useState<string | null>(initial.coverMediaId);
  const [galleryIds, setGalleryIds] = useState<string[]>(initial.galleryMediaIds);
  const [slugTouched, setSlugTouched] = useState(mode === "edit" || initial.slug.length > 0);
  const [nameValue, setNameValue] = useState(initial.name);
  const [slugValue, setSlugValue] = useState(mode === "edit" ? initial.slug : "");

  // On create, redirect to the new page's edit screen.
  useEffect(() => {
    if (mode === "create" && createState?.ok) {
      router.push(`/admin/collections/node/${createState.data}`);
    }
  }, [mode, createState, router]);

  // Auto-suggest the slug from the name until the user edits the slug field themselves.
  // The suggestion is derived during render so there is no extra state update cycle.
  const suggestedSlug = nameValue
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);

  const handleNameChange = (value: string) => {
    setNameValue(value);
    if (!slugTouched) setSlugValue("");
  };

  return (
    <AdminForm action={formAction} state={state} restoreWhen={(s) => Boolean(s && !(s as { ok: boolean }).ok)} className="space-y-6">
      {state && !state.ok ? <Alert>{state.error}</Alert> : null}
      {mode === "edit" && state?.ok ? <Alert tone="success">Page saved. Changes are live on the public website.</Alert> : null}

      <input type="hidden" name="treeId" value={initial.treeId} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Panel title="Basics">
            <div className="space-y-4">
              <Field label="Page type" htmlFor="node-kind" hint="Clusters hold other pages; products are leaves" error={fieldErrors?.kind}>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-md border p-3.5 transition-colors ${
                      kind === "cluster" ? "border-ink bg-paper" : "border-line bg-white hover:border-ink/30"
                    }`}
                  >
                    <input
                      type="radio"
                      name="kind"
                      value="cluster"
                      checked={kind === "cluster"}
                      onChange={() => setKind("cluster")}
                      className="mt-1 h-4 w-4 accent-ink"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-ink">Cluster</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-ink-muted">A category page. Clicking it opens its children.</span>
                    </span>
                  </label>
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-md border p-3.5 transition-colors ${
                      kind === "product" ? "border-ink bg-paper" : "border-line bg-white hover:border-ink/30"
                    }`}
                  >
                    <input
                      type="radio"
                      name="kind"
                      value="product"
                      checked={kind === "product"}
                      onChange={() => setKind("product")}
                      className="mt-1 h-4 w-4 accent-ink"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-ink">Product</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-ink-muted">A leaf page with a gallery and a specification table.</span>
                    </span>
                  </label>
                </div>
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name" htmlFor="node-name" required error={fieldErrors?.name}>
                  <TextInput
                    id="node-name"
                    name="name"
                    required
                    value={nameValue}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder={kind === "product" ? "e.g. Kashi Brocade Bridal Saree" : "e.g. Banarasi"}
                  />
                </Field>
                <Field
                  label="URL slug"
                  htmlFor="node-slug"
                  hint={slugTouched ? "Lowercase, hyphens only" : "Suggested from the name"}
                  error={fieldErrors?.slug}
                >
                  <TextInput
                    id="node-slug"
                    name="slug"
                    value={slugTouched ? slugValue : suggestedSlug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlugValue(e.target.value);
                    }}
                    placeholder="kashi-brocade-bridal-saree"
                  />
                </Field>
              </div>

              <Field
                label="Parent cluster"
                htmlFor="node-parent"
                hint="Top level appears directly under the collection"
                error={fieldErrors?.parentId}
              >
                <Select id="node-parent" name="parentId" value={parentId} onChange={(e) => setParentId(e.target.value)}>
                  <option value="">— Top level of {treeName} —</option>
                  {parentOptions.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Description" htmlFor="node-description" hint="Shown on the page and used for search and link previews" error={fieldErrors?.description}>
                <TextArea
                  id="node-description"
                  name="description"
                  rows={4}
                  defaultValue={initial.description}
                  placeholder={kind === "product" ? "A short editorial description of the piece." : "Introduce this category."}
                />
              </Field>
            </div>
          </Panel>

          {kind === "product" ? (
            <Panel title="Product details" description="Only shown on the public page — the website is a showcase, so there is no cart or checkout.">
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Reference / SKU" htmlFor="node-sku" hint="Optional" error={fieldErrors?.sku}>
                    <TextInput id="node-sku" name="sku" defaultValue={initial.sku} placeholder="BN-014" />
                  </Field>
                  <Field label="Price label" htmlFor="node-price" hint="Optional display text, e.g. ₹24,000" error={fieldErrors?.priceDisplay}>
                    <TextInput id="node-price" name="priceDisplay" defaultValue={initial.priceDisplay} placeholder="₹24,000" />
                  </Field>
                </div>

                <Field
                  label="Specifications"
                  htmlFor="node-specs"
                  hint="One per line: Key: Value"
                  error={fieldErrors?.specifications}
                >
                  <TextArea
                    id="node-specs"
                    name="specifications"
                    rows={8}
                    defaultValue={initial.specificationsText}
                    placeholder={"Fabric: Pure Katan silk\nWeave: Banarasi kadhwa brocade\nCare: Dry clean only"}
                    className="font-mono text-[13px]"
                  />
                </Field>
                <p className="-mt-2 flex items-start gap-2 text-xs leading-relaxed text-ink-muted">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
                  Add any keys you like — composition, care, dimensions, origin, styling notes. Rows appear in the same order as here.
                </p>
              </div>
            </Panel>
          ) : null}

          <Panel
            title={kind === "product" ? "Product gallery" : "Page gallery"}
            description="Images shown beneath the cover. For products these appear in the gallery on the product page."
          >
            <GalleryPicker value={galleryIds} onChange={setGalleryIds} options={mediaOptions} />
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Publishing">
            <div className="space-y-3">
              <Checkbox
                name="isPublished"
                label="Published on the website"
                hint="Hidden pages return a 404 for visitors but stay editable here."
                defaultChecked={initial.isPublished}
              />
              {kind === "product" ? (
                <Checkbox
                  name="isFeatured"
                  label="Featured on the home page"
                  hint="Featured products appear in the home page selection."
                  defaultChecked={initial.isFeatured}
                />
              ) : null}
            </div>
            {publicHref ? (
              <Link href={publicHref} target="_blank" className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-clay-deep hover:underline">
                Open live page
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.8} />
              </Link>
            ) : null}
          </Panel>

          <Panel title="Cover image">
            <MediaPicker
              name="coverMediaId"
              value={coverId}
              onChange={setCoverId}
              options={mediaOptions}
              label="Used on cards, listings and as the first product image"
              emptyLabel="No cover image"
              aspect="aspect-[4/5]"
            />
          </Panel>

          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton pendingLabel={mode === "create" ? "Creating…" : "Saving…"}>
              {mode === "create" ? "Create page" : "Save changes"}
            </SubmitButton>
            <Link
              href={`/admin/collections/${initial.treeId}`}
              className="inline-flex h-10 items-center rounded-md border border-line bg-white px-4 text-sm font-medium text-ink transition-colors hover:border-ink/40"
            >
              Back to {treeName}
            </Link>
          </div>
          {mode === "create" ? (
            <p className="text-xs text-ink-muted">
              Viewing: {treeSlug ? `/${treeSlug}` : treeName}. The page is added as the last sibling under the chosen parent.
            </p>
          ) : null}

          {mode === "edit" && initial.id ? (
            <Panel title="Delete page">
              <DeleteNodeButton nodeId={initial.id} treeId={initial.treeId} name={initial.name} hasChildren={initial.kind === "cluster"} />
            </Panel>
          ) : null}
        </div>
      </div>
    </AdminForm>
  );
}

function DeleteNodeButton({ nodeId, treeId, name, hasChildren }: { nodeId: string; treeId: string; name: string; hasChildren: boolean }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!confirming) {
    return (
      <>
        <p className="text-xs leading-relaxed text-ink-muted">
          Deleting removes “{name}”{hasChildren ? " together with every cluster and product inside it" : ""}. This cannot be undone.
        </p>
        <Button type="button" variant="secondary" size="sm" className="mt-3 text-red-700" onClick={() => setConfirming(true)}>
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
          Delete page…
        </Button>
      </>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-red-800">
        {hasChildren ? `Delete “${name}” and everything inside it?` : `Delete “${name}”?`}
      </p>
      {error ? (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="danger"
          size="sm"
          disabled={pending}
          onClick={async () => {
            setPending(true);
            setError(null);
            const res = await deleteNodeAction(nodeId);
            if (!res.ok) {
              setError(res.error);
              setPending(false);
              return;
            }
            router.push(`/admin/collections/${treeId}`);
            router.refresh();
          }}
        >
          {pending ? "Deleting…" : "Yes, delete"}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={pending}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
