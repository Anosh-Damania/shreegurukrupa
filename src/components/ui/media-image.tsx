import type { ImgHTMLAttributes } from "react";
import { fallbackWidthFor, variantWidthsFor } from "@/lib/domain/image";

export interface ImageLike {
  id: string;
  width: number;
  height: number;
  altText?: string | null;
}

export interface MediaImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "width" | "height" | "alt"> {
  media: ImageLike;
  /** Responsive `sizes` hint; also picks the fallback `src` width. */
  sizes?: string;
  /** Override the alt text; defaults to the media's stored alt text (or the fallback). */
  alt?: string;
  altFallback?: string;
  /** Above-the-fold images should set this so the browser fetches them first. */
  priority?: boolean;
  className?: string;
}

/**
 * Responsive image backed by our own media route. Generates a WebP `srcset` with `w`
 * descriptors across the stored variants so phones download small images and desktops
 * crisp ones, with no third-party image service involved.
 */
export function MediaImage({ media, sizes, alt, altFallback, priority, className, ...rest }: MediaImageProps) {
  const widths = variantWidthsFor(media.width);
  const srcSet = widths.map((w) => `/media/${media.id}/w/${w} ${w}w`).join(", ");
  const srcWidth = fallbackWidthFor(sizes, widths) || media.width;
  const resolvedAlt = alt ?? (media.altText && media.altText.trim() ? media.altText : (altFallback ?? ""));

  return (
    // eslint-disable-next-line @next/next/no-img-element -- self-hosted responsive variants, no Next image optimizer
    <img
      src={`/media/${media.id}/w/${srcWidth}`}
      srcSet={srcSet}
      sizes={sizes ?? "100vw"}
      width={media.width}
      height={media.height}
      alt={resolvedAlt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      draggable={false}
      className={className}
      {...rest}
    />
  );
}
