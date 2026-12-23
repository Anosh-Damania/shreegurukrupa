"use client";

import { useState } from "react";
import { MediaImage, type ImageLike } from "@/components/ui/media-image";

/**
 * Product gallery. On phones the images sit in a swipeable snap row with a counter; on
 * larger screens the first image is large with a thumbnail rail beneath it. All images are
 * rendered up front so the browser can lazy-load the ones below the fold.
 */
export function ProductGallery({ media, name }: { media: ImageLike[]; name: string }) {
  const [active, setActive] = useState(0);
  const [current, setCurrent] = useState(0);

  if (media.length === 0) {
    return (
      <div className="img-frame aspect-[4/5] rounded-xs bg-gradient-to-br from-sand to-paper-dim">
        <div className="flex h-full w-full items-center justify-center">
          <span className="font-display text-7xl text-ink/15">{name.slice(0, 1)}</span>
        </div>
      </div>
    );
  }

  const ordered = [media[active]!, ...media.filter((_, i) => i !== active)];

  return (
    <div>
      {/* Mobile: swipeable snap gallery */}
      <div
        className="no-scrollbar -mx-5 flex snap-x snap-mandatory overflow-x-auto sm:mx-0 sm:hidden"
        onScroll={(e) => {
          const el = e.currentTarget;
          const index = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
          setCurrent(Math.max(0, Math.min(media.length - 1, index)));
        }}
        aria-label={`${name} gallery`}
      >
        {media.map((m, index) => (
          <div key={m.id} className="img-frame aspect-[4/5] w-full shrink-0 snap-center">
            <MediaImage
              media={m}
              sizes="100vw"
              priority={index === 0}
              alt={m.altText || `${name} — view ${index + 1}`}
              className="h-full w-full object-cover"
            />
          </div>
        ))}
      </div>
      {media.length > 1 ? (
        <div className="mt-3 flex items-center justify-center gap-1.5 sm:hidden" aria-hidden>
          {media.map((m, index) => (
            <span key={m.id} className={`h-1.5 rounded-full transition-all ${index === current ? "w-5 bg-ink" : "w-1.5 bg-ink/20"}`} />
          ))}
        </div>
      ) : null}

      {/* Tablet and up: large active image + thumbnails */}
      <div className="hidden sm:block">
        <div className="img-frame aspect-[4/5] rounded-xs">
          <MediaImage
            key={ordered[0]!.id}
            media={ordered[0]!}
            sizes="(min-width: 1024px) 56vw, 100vw"
            priority
            alt={ordered[0]!.altText || name}
            className="h-full w-full animate-fade object-cover"
          />
        </div>
        {media.length > 1 ? (
          <div className="mt-4 grid grid-cols-5 gap-3 sm:grid-cols-6">
            {media.map((m, index) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setActive(index)}
                aria-label={`Show image ${index + 1} of ${media.length}`}
                aria-pressed={index === active}
                className={`img-frame aspect-[4/5] rounded-xs transition-all duration-300 ${
                  index === active ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : "opacity-70 hover:opacity-100"
                }`}
              >
                <MediaImage media={m} sizes="120px" alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
