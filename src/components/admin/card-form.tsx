"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { createCardAction, updateCardAction, deleteCardAction, type CreateState } from "@/app/admin/actions";
import { AdminForm, Alert, Button, Checkbox, Field, Panel, Select, SubmitButton, TextArea, TextInput } from "@/components/admin/ui";
import { MediaPicker } from "@/components/admin/media-picker";
import type { MediaOption, NodeLinkOption, TreeLinkOption } from "@/lib/domain/media-option";
import type { ActionResult } from "@/lib/actions";

export interface CardFormInitial {
  id?: string;
  title: string;
  subtitle: string;
  description: string;
  mediaId: string | null;
  linkType: "none" | "url" | "tree" | "node";
  linkUrl: string;
  linkTreeId: string | null;
  linkNodeId: string | null;
  isPublished: boolean;
}

export function CardForm({
  mode,
  initial,
  mediaOptions,
  treeOptions,
  nodeOptions,
}: {
  mode: "create" | "edit";
  initial: CardFormInitial;
  mediaOptions: MediaOption[];
  treeOptions: TreeLinkOption[];
  nodeOptions: NodeLinkOption[];
}) {
  const router = useRouter();
  const [createState, createFormAction] = useActionState<CreateState, FormData>(createCardAction, null);
  const boundUpdate = useMemo(() => (initial.id ? updateCardAction.bind(null, initial.id) : null), [initial.id]);
  const [updateState, updateFormAction] = useActionState<ActionResult | null, FormData>(
    boundUpdate ?? (async () => ({ ok: false as const, error: "Missing card id" })),
    null,
  );
  const state = mode === "create" ? createState : updateState;
  const formAction = mode === "create" ? createFormAction : updateFormAction;
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  const [linkType, setLinkType] = useState(initial.linkType);
  const [linkTreeId, setLinkTreeId] = useState(initial.linkTreeId ?? "");
  const [mediaId, setMediaId] = useState<string | null>(initial.mediaId);

  useEffect(() => {
    if (mode === "create" && createState?.ok) router.push(`/admin/cards/${createState.data}`);
  }, [mode, createState, router]);

  const pagesInTree = useMemo(() => nodeOptions.filter((n) => n.treeId === linkTreeId), [nodeOptions, linkTreeId]);

  return (
    <AdminForm action={formAction} state={state} restoreWhen={(s) => Boolean(s && !(s as { ok: boolean }).ok)} className="space-y-6">
      {state && !state.ok ? <Alert>{state.error}</Alert> : null}
      {mode === "edit" && state?.ok ? <Alert tone="success">Card saved. The home page has been updated.</Alert> : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Panel title="Card content">
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Title" htmlFor="card-title" required error={fieldErrors?.title}>
                  <TextInput id="card-title" name="title" required defaultValue={initial.title} placeholder="e.g. The Bridal Edit" />
                </Field>
                <Field label="Subtitle" htmlFor="card-subtitle" hint="Small label above the title" error={fieldErrors?.subtitle}>
                  <TextInput id="card-subtitle" name="subtitle" defaultValue={initial.subtitle} placeholder="The bridal edit" />
                </Field>
              </div>
              <Field label="Description" htmlFor="card-description" hint="Optional short paragraph" error={fieldErrors?.description}>
                <TextArea id="card-description" name="description" rows={3} defaultValue={initial.description} placeholder="A sentence or two shown over the image." />
              </Field>
            </div>
          </Panel>

          <Panel title="Link destination" description="Where the card takes a visitor when clicked.">
            <div className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-4">
                {(
                  [
                    { value: "none", label: "No link", hint: "Display only" },
                    { value: "tree", label: "Collection", hint: "A whole tree" },
                    { value: "node", label: "Page", hint: "A cluster or product" },
                    { value: "url", label: "Custom URL", hint: "Any address" },
                  ] as const
                ).map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex cursor-pointer flex-col rounded-md border p-3 transition-colors ${
                      linkType === opt.value ? "border-ink bg-paper" : "border-line bg-white hover:border-ink/30"
                    }`}
                  >
                    <span className="flex items-center gap-2 text-sm font-medium text-ink">
                      <input
                        type="radio"
                        name="linkType"
                        value={opt.value}
                        checked={linkType === opt.value}
                        onChange={() => setLinkType(opt.value)}
                        className="h-4 w-4 accent-ink"
                      />
                      {opt.label}
                    </span>
                    <span className="mt-1 pl-6 text-[11px] text-ink-muted">{opt.hint}</span>
                  </label>
                ))}
              </div>

              {linkType === "url" ? (
                <Field label="URL" htmlFor="card-url" hint="https://… or a site path like /silk/banarasi" error={fieldErrors?.linkUrl}>
                  <TextInput id="card-url" name="linkUrl" defaultValue={initial.linkUrl} placeholder="/silk" />
                </Field>
              ) : null}

              {linkType === "tree" ? (
                <Field label="Collection" htmlFor="card-tree" error={fieldErrors?.linkTreeId}>
                  <Select id="card-tree" name="linkTreeId" value={linkTreeId} onChange={(e) => setLinkTreeId(e.target.value)}>
                    <option value="">Choose a collection…</option>
                    {treeOptions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} (/{t.slug}){t.isPublished ? "" : " — draft"}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : null}

              {linkType === "node" ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Collection" htmlFor="card-node-tree">
                    <Select id="card-node-tree" value={linkTreeId} onChange={(e) => setLinkTreeId(e.target.value)}>
                      <option value="">Choose a collection…</option>
                      {treeOptions.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Page" htmlFor="card-node" error={fieldErrors?.linkNodeId}>
                    <Select id="card-node" name="linkNodeId" defaultValue={initial.linkNodeId ?? ""} disabled={!linkTreeId}>
                      <option value="">{linkTreeId ? "Choose a page…" : "Pick a collection first"}</option>
                      {pagesInTree.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.label} · {n.kind}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
              ) : null}
              {linkType === "node" ? <input type="hidden" name="linkTreeId" value={linkTreeId} /> : null}
            </div>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Publishing">
            <Checkbox name="isPublished" label="Show this card on the home page" defaultChecked={initial.isPublished} />
          </Panel>
          <Panel title="Background image">
            <MediaPicker
              name="mediaId"
              value={mediaId}
              onChange={setMediaId}
              options={mediaOptions}
              label="Shown behind the title"
              emptyLabel="No image"
              aspect="aspect-[4/5]"
            />
          </Panel>
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton pendingLabel={mode === "create" ? "Creating…" : "Saving…"}>{mode === "create" ? "Create card" : "Save card"}</SubmitButton>
            <Link href="/admin/cards" className="inline-flex h-10 items-center rounded-md border border-line bg-white px-4 text-sm font-medium text-ink transition-colors hover:border-ink/40">
              All cards
            </Link>
          </div>
          {mode === "edit" && initial.id ? (
            <Panel title="Delete card">
              <DeleteCardButton cardId={initial.id} title={initial.title} />
            </Panel>
          ) : null}
        </div>
      </div>
    </AdminForm>
  );
}

function DeleteCardButton({ cardId, title }: { cardId: string; title: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!confirming) {
    return (
      <>
        <p className="text-xs leading-relaxed text-ink-muted">Remove “{title}” from the home page. The image is kept in the media library.</p>
        <Button type="button" variant="secondary" size="sm" className="mt-3 text-red-700" onClick={() => setConfirming(true)}>
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
          Delete card…
        </Button>
      </>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-red-800">Delete “{title}”?</p>
      {error ? <p role="alert" className="text-xs text-red-700">{error}</p> : null}
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="danger"
          size="sm"
          disabled={pending}
          onClick={async () => {
            setPending(true);
            setError(null);
            const res = await deleteCardAction(cardId);
            if (!res.ok) {
              setError(res.error);
              setPending(false);
              return;
            }
            router.push("/admin/cards");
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
