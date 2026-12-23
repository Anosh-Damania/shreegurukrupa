"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ImageIcon, ImageOff, Search, X } from "lucide-react";
import type { MediaOption } from "@/lib/domain/media-option";
import { Button } from "@/components/admin/ui";

/* -------------------------------------------------------------------------- */
/*  Modal                                                                      */
/* -------------------------------------------------------------------------- */

export function MediaLibraryModal({
  open,
  onClose,
  options,
  selectedIds,
  onPick,
  multiple = false,
  title = "Choose an image",
}: {
  open: boolean;
  onClose: () => void;
  options: MediaOption[];
  selectedIds: string[];
  onPick: (id: string) => void;
  multiple?: boolean;
  title?: string;
}) {
  const [query, setQuery] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    // Reset the search and focus asynchronously so the effect only synchronizes with the
    // browser (focus) and never calls setState synchronously during render commit.
    const t = window.setTimeout(() => {
      setQuery("");
      searchRef.current?.focus();
    }, 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.filename.toLowerCase().includes(q) || o.altText.toLowerCase().includes(q));
  }, [options, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close image picker" className="absolute inset-0 bg-ink/55" onClick={onClose} />
      <div ref={dialogRef} className="relative flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-xl bg-paper shadow-lift sm:max-h-[82vh] sm:rounded-xl">
        <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
          <h2 className="font-display text-xl text-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-soft hover:bg-paper-dim">
            <X className="h-5 w-5" strokeWidth={1.6} />
          </button>
        </div>
        <div className="border-b border-line px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" strokeWidth={1.6} />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by file name or alt text…"
              aria-label="Search images"
              className="h-10 w-full rounded-md border border-line bg-white pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted/60 focus:border-ink focus:outline-none"
            />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {options.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-muted">
              No images yet. Upload one from the <span className="font-medium text-ink">Media</span> section first.
            </p>
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-muted">No images match “{query}”.</p>
          ) : (
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
              {filtered.map((m) => {
                const active = selectedIds.includes(m.id);
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onPick(m.id);
                        if (!multiple) onClose();
                      }}
                      aria-pressed={active}
                      className={`group relative block w-full overflow-hidden rounded-md border-2 bg-paper-dim text-left transition-all ${
                        active ? "border-clay" : "border-transparent hover:border-ink/30"
                      }`}
                    >
                      <span className="img-frame block aspect-[4/5] w-full">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/media/${m.id}/w/320`} alt={m.altText || m.filename} loading="lazy" className="h-full w-full object-cover" />
                      </span>
                      {active ? (
                        <span className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-clay text-white">
                          <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                        </span>
                      ) : null}
                      <span className="block truncate px-2 py-1.5 text-[11px] text-ink-soft">{m.altText || m.filename}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-line bg-white px-5 py-3">
          <span className="text-xs text-ink-muted">
            {filtered.length} of {options.length} images
          </span>
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            {multiple ? "Done" : "Cancel"}
          </Button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Single image field                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Controlled single-image selector backed by a hidden input so it submits with a plain
 * `<form action={formAction}>`. Shows a preview, a clear button and opens the library modal.
 */
export function MediaPicker({
  name,
  value,
  onChange,
  options,
  label = "Image",
  emptyLabel = "No image selected",
  aspect = "aspect-[4/3]",
  className = "",
}: {
  name: string;
  value: string | null;
  onChange: (id: string | null) => void;
  options: MediaOption[];
  label?: string;
  emptyLabel?: string;
  aspect?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = value ? options.find((o) => o.id === value) : undefined;

  return (
    <div className={className}>
      <input type="hidden" name={name} value={value ?? ""} />
      <div className={`img-frame ${aspect} w-full rounded-md border border-line`}>
        {selected ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/media/${selected.id}/w/640`} alt={selected.altText || selected.filename} className="h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-ink-muted">
            <ImageIcon className="h-6 w-6" strokeWidth={1.4} />
            <span className="text-xs">{emptyLabel}</span>
          </span>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
          <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.8} />
          {selected ? "Change image" : "Choose image"}
        </Button>
        {selected ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
            <ImageOff className="h-3.5 w-3.5" strokeWidth={1.8} />
            Remove
          </Button>
        ) : null}
        <span className="truncate text-[11px] text-ink-muted">{selected ? selected.altText || selected.filename : label}</span>
      </div>
      <MediaLibraryModal
        open={open}
        onClose={() => setOpen(false)}
        options={options}
        selectedIds={value ? [value] : []}
        onPick={(id) => onChange(id)}
        title="Choose an image"
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Ordered gallery field                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Controlled ordered gallery selector. Submits one hidden `galleryMediaIds` input per
 * selected image, in display order.
 */
export function GalleryPicker({
  name = "galleryMediaIds",
  value,
  onChange,
  options,
  max = 24,
  hint = "The cover image is shown first on the public page; gallery images follow in this order.",
}: {
  name?: string;
  value: string[];
  onChange: (ids: string[]) => void;
  options: MediaOption[];
  max?: number;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const byId = useMemo(() => new Map(options.map((o) => [o.id, o])), [options]);

  const move = (index: number, delta: number) => {
    const next = [...value];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target]!, next[index]!];
    onChange(next);
  };

  return (
    <div>
      {value.map((id) => (
        <input key={id} type="hidden" name={name} value={id} />
      ))}
      {value.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-line bg-paper px-4 py-8 text-center">
          <ImageIcon className="h-6 w-6 text-ink-muted" strokeWidth={1.4} />
          <p className="text-sm text-ink-muted">No gallery images yet.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
          {value.map((id, index) => {
            const m = byId.get(id);
            return (
              <li key={id} className="overflow-hidden rounded-md border border-line bg-white">
                <div className="img-frame aspect-[4/5] w-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/media/${id}/w/320`} alt={m?.altText || m?.filename || ""} className="h-full w-full object-cover" />
                  <span className="absolute top-1.5 left-1.5 rounded bg-ink/75 px-1.5 py-0.5 text-[10px] font-semibold text-paper">{index + 1}</span>
                </div>
                <div className="flex items-center justify-between gap-1 p-1">
                  <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label="Move earlier" className="inline-flex h-7 w-7 items-center justify-center rounded text-xs text-ink-soft hover:bg-paper-dim disabled:opacity-30">
                    ←
                  </button>
                  <button type="button" onClick={() => onChange(value.filter((v) => v !== id))} aria-label="Remove image" className="inline-flex h-7 w-7 items-center justify-center rounded text-ink-muted hover:bg-paper-dim hover:text-red-700">
                    <X className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                  <button type="button" onClick={() => move(index, 1)} disabled={index === value.length - 1} aria-label="Move later" className="inline-flex h-7 w-7 items-center justify-center rounded text-xs text-ink-soft hover:bg-paper-dim disabled:opacity-30">
                    →
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)} disabled={value.length >= max}>
          <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.8} />
          Add images
        </Button>
        <span className="text-[11px] text-ink-muted">{value.length} / {max} selected</span>
      </div>
      {hint ? <p className="mt-2 text-xs leading-relaxed text-ink-muted">{hint}</p> : null}
      <MediaLibraryModal
        open={open}
        onClose={() => setOpen(false)}
        options={options}
        selectedIds={value}
        multiple
        onPick={(id) => {
          if (value.includes(id) || value.length >= max) return;
          onChange([...value, id]);
        }}
        title="Add gallery images"
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Read-only thumbnail                                                        */
/* -------------------------------------------------------------------------- */

export function MediaThumb({ media, className = "" }: { media: MediaOption | null | undefined; className?: string }) {
  if (!media) {
    return (
      <span className={`img-frame flex items-center justify-center rounded bg-paper-dim text-ink-muted ${className}`}>
        <ImageIcon className="h-4 w-4" strokeWidth={1.5} />
      </span>
    );
  }
  return (
    <span className={`img-frame rounded ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/media/${media.id}/w/320`} alt={media.altText || media.filename} loading="lazy" className="h-full w-full object-cover" />
    </span>
  );
}
