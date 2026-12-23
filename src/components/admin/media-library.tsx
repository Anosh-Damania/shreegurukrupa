"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ImagePlus, Loader2, Pencil, Trash2, UploadCloud, X } from "lucide-react";
import { uploadMediaAction, updateMediaAltAction as AltEditorAction, deleteMediaAction, type UploadState } from "@/app/admin/actions";
import { AdminForm, Alert, Field, SubmitButton, TextInput } from "@/components/admin/ui";

/* -------------------------------------------------------------------------- */
/*  Upload form                                                                */
/* -------------------------------------------------------------------------- */

export function MediaUploadForm() {
  const router = useRouter();
  const [state, formAction] = useActionState<UploadState, FormData>(uploadMediaAction, null);

  // Refresh the library after a successful upload. The form fields are keyed by upload id
  // so they remount empty for the next upload.
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);

  return (
    <AdminForm action={formAction} state={state} restoreWhen={(s) => Boolean(s && !(s as { ok: boolean }).ok)} className="space-y-4">
      {state && !state.ok ? <Alert>{state.error}</Alert> : null}
      {state?.ok ? <Alert tone="success">“{state.data.filename}” uploaded and resized.</Alert> : null}
      <UploadFields key={state?.ok ? state.data.id : "new"} />
      <SubmitButton pendingLabel="Uploading & resizing…" className="w-full">
        <ImagePlus className="h-4 w-4" strokeWidth={1.8} />
        Upload image
      </SubmitButton>
    </AdminForm>
  );
}

function UploadFields() {
  const [fileLabel, setFileLabel] = useState<string | null>(null);
  return (
    <>
      <div>
        <label htmlFor="media-file" className="mb-1.5 block text-xs font-semibold tracking-wide text-ink-soft uppercase">
          Image file <span className="text-clay">*</span>
        </label>
        <label
          htmlFor="media-file"
          className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-ink/25 bg-paper px-4 py-7 text-center transition-colors hover:border-clay hover:bg-paper-dim/60"
        >
          <UploadCloud className="h-6 w-6 text-ink-muted" strokeWidth={1.5} />
          <span className="text-sm font-medium text-ink">{fileLabel ?? "Click to choose an image"}</span>
          <span className="text-[11px] text-ink-muted">JPEG, PNG, WebP, AVIF, GIF or TIFF · up to 12 MB</span>
        </label>
        <input
          id="media-file"
          name="file"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/tiff"
          required
          className="sr-only"
          onChange={(e) => setFileLabel(e.target.files?.[0]?.name ?? null)}
        />
      </div>
      <Field label="Alt text" htmlFor="media-alt" hint="Describe the image for screen readers and search engines">
        <TextInput id="media-alt" name="altText" placeholder="e.g. Folded Kanchipuram silk saree with gold zari border" maxLength={300} />
      </Field>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*  Library grid                                                               */
/* -------------------------------------------------------------------------- */

export interface MediaRow {
  id: string;
  filename: string;
  altText: string;
  width: number;
  height: number;
  sizeBytes: number;
  createdAt: string;
  usage: number;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MediaGrid({ items }: { items: MediaRow[] }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  const remove = async (id: string) => {
    setPending(true);
    setError(null);
    const res = await deleteMediaAction(id);
    setPending(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setConfirmId(null);
    router.refresh();
  };

  return (
    <div>
      {error ? <Alert>{error}</Alert> : null}
      <ul className="mt-2 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
        {items.map((m) => (
          <li key={m.id} className="flex flex-col overflow-hidden rounded-lg border border-line bg-white">
            <div className="relative aspect-square w-full overflow-hidden bg-paper-dim">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/media/${m.id}/w/640`} alt={m.altText || m.filename} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            </div>
            <div className="flex flex-1 flex-col gap-2 p-3">
              {editingId === m.id ? (
                <AltEditor
                  mediaId={m.id}
                  initialAlt={m.altText}
                  onDone={(saved) => {
                    setEditingId(null);
                    if (saved) router.refresh();
                  }}
                />
              ) : (
                <>
                  <p className="line-clamp-2 min-h-[2rem] text-xs leading-snug text-ink" title={m.altText}>
                    {m.altText || <span className="text-ink-muted italic">No alt text</span>}
                  </p>
                  <p className="truncate text-[11px] text-ink-muted" title={m.filename}>
                    {m.filename}
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    {m.width}×{m.height} · {formatBytes(m.sizeBytes)}
                  </p>
                  <div className="mt-auto flex items-center justify-between gap-1 border-t border-line pt-2">
                    <span className={`text-[11px] ${m.usage > 0 ? "text-ink-soft" : "text-ink-muted"}`}>
                      {m.usage > 0 ? `Used in ${m.usage} place${m.usage === 1 ? "" : "s"}` : "Unused"}
                    </span>
                    <span className="flex items-center gap-0.5">
                      <button type="button" onClick={() => { setError(null); setEditingId(m.id); }} aria-label={`Edit alt text for ${m.filename}`} title="Edit alt text" className="inline-flex h-7 w-7 items-center justify-center rounded text-ink-muted hover:bg-paper-dim hover:text-ink">
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} />
                      </button>
                      {confirmId === m.id ? (
                        <span className="flex items-center gap-1">
                          <button type="button" disabled={pending} onClick={() => remove(m.id)} className="inline-flex h-7 items-center rounded bg-red-700 px-2 text-[11px] font-medium text-white hover:bg-red-800 disabled:opacity-60">
                            {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : "Delete"}
                          </button>
                          <button type="button" onClick={() => setConfirmId(null)} aria-label="Cancel delete" className="inline-flex h-7 w-7 items-center justify-center rounded text-ink-muted hover:bg-paper-dim">
                            <X className="h-3.5 w-3.5" strokeWidth={2} />
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => { setError(null); setConfirmId(m.id); }}
                          aria-label={`Delete ${m.filename}`}
                          title={m.usage > 0 ? "In use — remove it from its pages first" : "Delete image"}
                          className="inline-flex h-7 w-7 items-center justify-center rounded text-ink-muted hover:bg-paper-dim hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                        </button>
                      )}
                    </span>
                  </div>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AltEditor({ mediaId, initialAlt, onDone }: { mediaId: string; initialAlt: string; onDone: (saved: boolean) => void }) {
  const [value, setValue] = useState(initialAlt);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const bound = AltEditorAction.bind(null, mediaId);

  return (
    <form
      action={async (fd) => {
        setPending(true);
        setError(null);
        const res = await bound(null, fd);
        setPending(false);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        onDone(true);
      }}
      className="flex flex-1 flex-col gap-2"
    >
      {error ? <p role="alert" className="text-[11px] text-red-700">{error}</p> : null}
      <label htmlFor={`alt-${mediaId}`} className="sr-only">
        Alt text
      </label>
      <textarea
        id={`alt-${mediaId}`}
        name="altText"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        rows={3}
        maxLength={300}
        autoFocus
        className="w-full rounded-md border border-line bg-white px-2.5 py-2 text-xs text-ink focus:border-ink focus:outline-none"
      />
      <div className="flex items-center gap-1.5">
        <button type="submit" disabled={pending} className="inline-flex h-7 items-center gap-1 rounded bg-ink px-2.5 text-[11px] font-medium text-paper hover:bg-clay-deep disabled:opacity-60">
          {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" strokeWidth={2.2} />}
          Save
        </button>
        <button type="button" onClick={() => onDone(false)} className="inline-flex h-7 items-center rounded px-2 text-[11px] text-ink-muted hover:bg-paper-dim">
          Cancel
        </button>
      </div>
    </form>
  );
}
