import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { MediaImage } from "@/components/ui/media-image";
import { searchPublic } from "@/lib/services/catalog-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Search",
  description: "Search the collection by name or description.",
  robots: { index: false, follow: true },
};

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const params = await searchParams;
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  const query = (raw ?? "").trim().slice(0, 80);
  const results = query.length >= 2 ? await searchPublic(query) : [];

  return (
    <div className="mx-auto max-w-4xl px-5 py-12 sm:px-8 sm:py-16 lg:px-12">
      <p className="eyebrow text-clay-deep">Search</p>
      <h1 className="font-display mt-3 text-4xl sm:text-5xl">Find a piece</h1>
      <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-soft">
        Search across every collection by name or description.
      </p>

      <form action="/search" method="get" role="search" className="relative mt-7">
        <label htmlFor="search-input" className="sr-only">
          Search the collection
        </label>
        <input
          id="search-input"
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Try “silk”, “jamdani”, “banarasi”…"
          maxLength={80}
          autoComplete="off"
          className="h-14 w-full rounded-full border border-line bg-white pr-32 pl-6 text-base text-ink placeholder:text-ink-muted/70 focus:border-ink focus:outline-none"
        />
        <button
          type="submit"
          className="absolute top-1.5 right-1.5 inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[11px] font-semibold tracking-[0.18em] text-paper uppercase transition-colors hover:bg-clay-deep"
        >
          <Search className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Search
        </button>
      </form>

      <div className="mt-10" aria-live="polite">
        {query.length > 0 && query.length < 2 ? (
          <p className="text-sm text-ink-muted">Type at least two characters to search.</p>
        ) : null}

        {query.length >= 2 ? (
          results.length === 0 ? (
            <div className="rounded-xs border border-dashed border-line bg-paper-dim/40 px-6 py-14 text-center">
              <p className="font-display text-2xl">No matches for “{query}”</p>
              <p className="mt-2 text-sm text-ink-muted">Try a broader word, or browse the collections from the menu.</p>
            </div>
          ) : (
            <>
              <p className="text-[11px] font-medium tracking-[0.16em] text-ink-muted uppercase">
                {results.length} {results.length === 1 ? "result" : "results"} for “{query}”
              </p>
              <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {results.map((r) => (
                  <li key={r.href}>
                    <Link
                      href={r.href}
                      className="group flex items-center gap-4 rounded-xs border border-line bg-white/60 p-3 transition-colors hover:border-ink/30 hover:bg-white"
                    >
                      <div className="img-frame h-20 w-16 shrink-0 rounded-xs">
                        {r.cover ? (
                          <MediaImage media={r.cover} sizes="80px" altFallback={r.name} className="h-full w-full object-cover" />
                        ) : (
                          <div className="absolute inset-0 bg-gradient-to-br from-sand to-paper-dim" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-semibold tracking-[0.16em] text-ink-muted uppercase">
                          {r.kind === "cluster" ? "Collection" : "Piece"}
                        </p>
                        <p className="font-display mt-0.5 text-lg leading-snug text-ink group-hover:text-clay-deep">{r.name}</p>
                        {r.description ? <p className="mt-0.5 line-clamp-1 text-sm text-ink-muted">{r.description}</p> : null}
                      </div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" strokeWidth={1.5} aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )
        ) : null}
      </div>
    </div>
  );
}
