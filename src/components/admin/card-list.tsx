"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ChevronDown, ChevronUp, Eye, EyeOff, Pencil } from "lucide-react";
import { reorderCardsAction, setCardPublishedAction, deleteCardAction } from "@/app/admin/actions";
import { Badge, Button } from "@/components/admin/ui";
import { ConfirmButton } from "@/components/admin/tree-controls";

export interface CardRow {
  id: string;
  title: string;
  subtitle: string;
  mediaUrl: string | null;
  mediaAlt: string;
  linkLabel: string;
  linkHref: string | null;
  isPublished: boolean;
}

/** Ordered list of home page cards with reorder, publish toggle, edit and delete. */
export function CardList({ cards }: { cards: CardRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= cards.length) return;
    const ids = cards.map((c) => c.id);
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    setError(null);
    startTransition(async () => {
      const res = await reorderCardsAction(ids);
      if (!res.ok) setError(res.error);
      router.refresh();
    });
  };

  const togglePublish = (card: CardRow) => {
    setError(null);
    startTransition(async () => {
      const res = await setCardPublishedAction(card.id, !card.isPublished);
      if (!res.ok) setError(res.error);
      router.refresh();
    });
  };

  return (
    <div>
      {error ? <p role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p> : null}
      <ul className="space-y-3">
        {cards.map((card, index) => (
          <li key={card.id} className="flex flex-col gap-4 rounded-lg border border-line bg-paper p-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <span className="img-frame h-20 w-16 shrink-0 rounded">
                {card.mediaUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={card.mediaUrl} alt={card.mediaAlt} loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center text-[10px] text-ink-muted">No image</span>
                )}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-ink">{card.title}</span>
                  {card.isPublished ? <Badge tone="success">Live</Badge> : <Badge tone="warning">Hidden</Badge>}
                </div>
                {card.subtitle ? <p className="mt-0.5 text-xs text-ink-muted">{card.subtitle}</p> : null}
                <p className="mt-1 truncate text-xs text-ink-soft">
                  {card.linkLabel}
                  {card.linkHref ? <span className="ml-1 text-ink-muted">→ {card.linkHref}</span> : null}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
              <Button type="button" variant="ghost" size="sm" onClick={() => move(index, -1)} disabled={pending || index === 0} aria-label={`Move ${card.title} up`}>
                <ChevronUp className="h-4 w-4" strokeWidth={1.8} />
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => move(index, 1)} disabled={pending || index === cards.length - 1} aria-label={`Move ${card.title} down`}>
                <ChevronDown className="h-4 w-4" strokeWidth={1.8} />
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => togglePublish(card)} disabled={pending} aria-label={card.isPublished ? `Hide ${card.title}` : `Show ${card.title}`} title={card.isPublished ? "Hide from home page" : "Show on home page"}>
                {card.isPublished ? <Eye className="h-4 w-4" strokeWidth={1.7} /> : <EyeOff className="h-4 w-4" strokeWidth={1.7} />}
              </Button>
              <Link
                href={`/admin/cards/${card.id}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-ink-soft hover:bg-paper-dim hover:text-ink"
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} />
                Edit
              </Link>
              <ConfirmButton
                label=""
                icon={<span className="text-xs">Delete</span>}
                confirmLabel={`Delete “${card.title}”?`}
                onConfirm={() => deleteCardAction(card.id)}
                onDone={(ok) => {
                  if (ok) router.refresh();
                }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
