import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/** Empty state shown when a collection or cluster has no published children yet. */
export function EmptyCollection({ treeName }: { treeName?: string }) {
  return (
    <div className="flex flex-col items-center rounded-xs border border-dashed border-line bg-paper-dim/40 px-6 py-20 text-center">
      <p className="font-display text-2xl text-ink">Nothing here just yet</p>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink-muted">
        {treeName ? `The ${treeName} collection is being curated. Check back soon, or browse the other collections.` : "Pieces are being added to this collection. Check back soon."}
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 rounded-full border border-ink px-5 py-2.5 text-[11px] font-semibold tracking-[0.18em] uppercase transition-colors hover:bg-ink hover:text-paper"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Back to home
      </Link>
    </div>
  );
}

/** Section header with a count on the right, used on tree/cluster pages. */
export function ListingHeading({ title, count, unit = "item" }: { title: string; count: number; unit?: string }) {
  return (
    <div className="flex items-end justify-between gap-4 border-b border-line pb-4">
      <h2 className="font-display text-2xl sm:text-3xl">{title}</h2>
      <span className="text-[11px] font-medium tracking-[0.16em] text-ink-muted uppercase">
        {count} {count === 1 ? unit : `${unit}s`}
      </span>
    </div>
  );
}
