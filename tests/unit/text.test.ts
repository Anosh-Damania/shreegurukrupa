import { describe, expect, it } from "vitest";
import {
  formatSpecificationsText,
  initials,
  normalizeSpecifications,
  parseSpecificationsText,
  splitParagraphs,
  toKeyId,
  truncate,
} from "@/lib/domain/text";

describe("specifications parsing", () => {
  it("parses one Key: Value per line and preserves order", () => {
    const parsed = parseSpecificationsText("Material: 100% silk\nFit: Relaxed\nCare: Dry clean");
    expect(Object.entries(parsed)).toEqual([
      ["Material", "100% silk"],
      ["Fit", "Relaxed"],
      ["Care", "Dry clean"],
    ]);
  });

  it("keeps colons inside values", () => {
    expect(parseSpecificationsText("Ratio: 60:40 linen:cotton")).toEqual({ Ratio: "60:40 linen:cotton" });
  });

  it("treats a line without a colon as a key with an empty value", () => {
    expect(parseSpecificationsText("Handmade\nOrigin: Portugal")).toEqual({ Handmade: "", Origin: "Portugal" });
  });

  it("ignores blank lines, empty keys and CRLF endings", () => {
    expect(parseSpecificationsText("  \r\n: nothing\r\nMaterial: Wool\r\n\r\n")).toEqual({ Material: "Wool" });
  });

  it("keeps the first occurrence of duplicate keys", () => {
    expect(parseSpecificationsText("Fit: Slim\nFit: Loose")).toEqual({ Fit: "Slim" });
  });

  it("drops keys longer than 80 characters", () => {
    const longKey = "k".repeat(81);
    expect(parseSpecificationsText(`${longKey}: x\nGood: y`)).toEqual({ Good: "y" });
  });

  it("round-trips through the textarea format", () => {
    const original = { Material: "Cashmere", Origin: "Scotland", Notes: "40:60 blend" };
    expect(parseSpecificationsText(formatSpecificationsText(original))).toEqual(original);
  });

  it("formats entries without values as a bare key", () => {
    expect(formatSpecificationsText({ Handmade: "", Origin: "Italy" })).toBe("Handmade\nOrigin: Italy");
  });

  it("normalises arbitrary maps: trims, skips empty keys, truncates long values", () => {
    const normalized = normalizeSpecifications({
      "  Material  ": "  Linen  ",
      "": "ignored",
      Long: "x".repeat(600),
    });
    expect(normalized.Material).toBe("Linen");
    expect(Object.keys(normalized)).not.toContain("");
    expect(normalized.Long.length).toBe(500);
  });

  it("handles null and undefined input safely", () => {
    expect(normalizeSpecifications(null)).toEqual({});
    expect(normalizeSpecifications(undefined)).toEqual({});
  });

  it("is not vulnerable to prototype-polluting keys", () => {
    const parsed = parseSpecificationsText("__proto__: polluted\nConstructor: x");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(parsed)).toBe(Object.prototype);
    expect(parsed.Constructor).toBe("x");
  });
});

describe("text helpers", () => {
  it("splits paragraphs on blank lines", () => {
    expect(splitParagraphs("First line.\n\nSecond paragraph.\nStill second.")).toEqual([
      "First line.",
      "Second paragraph.\nStill second.",
    ]);
  });

  it("builds stable key ids", () => {
    expect(toKeyId("Care Instructions")).toBe("care-instructions");
    expect(toKeyId("!!!")).toBe("spec");
  });

  it("truncates at word boundaries", () => {
    expect(truncate("The quick brown fox jumps over the lazy dog", 20)).toBe("The quick brown fox…");
    expect(truncate("short", 20)).toBe("short");
  });

  it("builds initials from up to two names", () => {
    expect(initials("Anosh Damania")).toBe("AD");
    expect(initials("srigurukripa")).toBe("S");
    expect(initials("  John   Ronald  Tolkien ")).toBe("JR");
  });
});
