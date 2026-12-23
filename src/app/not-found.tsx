import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 py-20 text-center">
      <p className="eyebrow text-clay-deep">404</p>
      <h1 className="font-display mt-4 text-5xl leading-[1.05] sm:text-6xl">This page has moved on.</h1>
      <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink-soft">
        The piece or collection you were looking for is no longer here. Explore the current collections instead.
      </p>
      <Link
        href="/"
        className="mt-8 inline-flex items-center rounded-full bg-ink px-7 py-3.5 text-[11px] font-semibold tracking-[0.2em] text-paper uppercase transition-colors hover:bg-clay-deep"
      >
        Back to the showcase
      </Link>
    </div>
  );
}
