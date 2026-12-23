import { describe, expect, it } from "vitest";
import { AVATAR_WIDTH, VARIANT_WIDTHS, fallbackWidthFor, pickVariantWidth, variantWidthsFor } from "@/lib/domain/image";

describe("variantWidthsFor", () => {
  it("produces every standard width for a large image", () => {
    expect(variantWidthsFor(2400)).toEqual([96, 320, 640, 960, 1280, 1920]);
  });

  it("never upscales: the natural width is the largest rendition", () => {
    expect(variantWidthsFor(700)).toEqual([96, 320, 640, 700]);
  });

  it("exact standard widths do not duplicate entries", () => {
    expect(variantWidthsFor(640)).toEqual([96, 320, 640]);
  });

  it("tiny images get only their own width", () => {
    expect(variantWidthsFor(80)).toEqual([80]);
    expect(variantWidthsFor(AVATAR_WIDTH)).toEqual([96]);
  });

  it("starts with the widths in ascending order", () => {
    const widths = variantWidthsFor(1200);
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
    expect(widths[0]).toBe(AVATAR_WIDTH);
  });
});

describe("pickVariantWidth", () => {
  const available = [96, 320, 640, 960];

  it("returns the smallest stored width that is >= the request", () => {
    expect(pickVariantWidth(available, 100)).toBe(320);
    expect(pickVariantWidth(available, 640)).toBe(640);
  });

  it("clamps requests above the largest stored width to the largest", () => {
    expect(pickVariantWidth(available, 4000)).toBe(960);
  });

  it("returns the smallest width for tiny requests", () => {
    expect(pickVariantWidth(available, 10)).toBe(96);
  });

  it("returns null when nothing is stored", () => {
    expect(pickVariantWidth([], 320)).toBeNull();
  });

  it("does not rely on the input being sorted", () => {
    expect(pickVariantWidth([960, 96, 640, 320], 500)).toBe(640);
  });
});

describe("fallbackWidthFor", () => {
  const stored = [...VARIANT_WIDTHS];

  it("uses the largest stored width when no sizes hint is given", () => {
    expect(fallbackWidthFor(undefined, stored)).toBe(1920);
  });

  it("honours an explicit px hint", () => {
    expect(fallbackWidthFor("(min-width: 1024px) 400px, 100vw", stored)).toBe(640);
  });

  it("converts a vw hint against a desktop viewport", () => {
    // 50vw at 1440px = 720 -> next stored width up is 960.
    expect(fallbackWidthFor("(min-width: 1024px) 50vw, 100vw", stored)).toBe(960);
  });

  it("clamps to the largest stored width when the hint exceeds it", () => {
    expect(fallbackWidthFor("100vw", [96, 320, 640])).toBe(640);
  });

  it("returns 0 for an empty variant list", () => {
    expect(fallbackWidthFor("100vw", [])).toBe(0);
  });
});
