import { describe, expect, it } from "vitest";
import { hashPassword, validatePasswordStrength, verifyPassword } from "@/lib/auth/password";

describe("password hashing", () => {
  it("produces a self-describing scrypt hash that verifies", async () => {
    const hash = await hashPassword("Correct-Horse-Battery-9");
    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    await expect(verifyPassword("Correct-Horse-Battery-9", hash)).resolves.toBe(true);
  });

  it("salts each hash so identical passwords get different hashes", async () => {
    const a = await hashPassword("Same-Password-123");
    const b = await hashPassword("Same-Password-123");
    expect(a).not.toBe(b);
    await expect(verifyPassword("Same-Password-123", a)).resolves.toBe(true);
    await expect(verifyPassword("Same-Password-123", b)).resolves.toBe(true);
  });

  it("rejects a wrong password", async () => {
    const hash = await hashPassword("Right-Password-123");
    await expect(verifyPassword("right-password-123", hash)).resolves.toBe(false);
    await expect(verifyPassword("", hash)).resolves.toBe(false);
  });

  it("rejects malformed, truncated or tampered stored hashes without throwing", async () => {
    await expect(verifyPassword("x", "")).resolves.toBe(false);
    await expect(verifyPassword("x", "plain-text-password")).resolves.toBe(false);
    await expect(verifyPassword("x", "scrypt$notanumber$8$1$AAAA$AAAA")).resolves.toBe(false);
    await expect(verifyPassword("x", "scrypt$16384$8$1$!!!notbase64!!!$AAAA")).resolves.toBe(false);
    await expect(verifyPassword("x", "bcrypt$16384$8$1$AAAA$AAAA")).resolves.toBe(false);
    // Absurd cost parameters are refused rather than allowed to exhaust memory.
    await expect(verifyPassword("x", "scrypt$99999999$8$1$AAAA$AAAA")).resolves.toBe(false);
  });

  it("treats unicode normalisation consistently (NFKC)", async () => {
    // Composed vs decomposed form of "é" must hash and verify identically.
    const composed = "Caf\u00e9-Password-1";
    const decomposed = "Cafe\u0301-Password-1";
    const hash = await hashPassword(composed);
    await expect(verifyPassword(decomposed, hash)).resolves.toBe(true);
  });
});

describe("validatePasswordStrength", () => {
  it("requires at least 10 characters", () => {
    expect(validatePasswordStrength("Ab1!short")).toMatch(/at least 10/);
  });

  it("requires three of four character classes", () => {
    expect(validatePasswordStrength("alllowercaseletters")).toMatch(/three of/);
    expect(validatePasswordStrength("alllowercase1")).toMatch(/three of/);
    expect(validatePasswordStrength("AllLowercase1")).toBeNull();
    expect(validatePasswordStrength("alllowercase1!")).toBeNull();
    expect(validatePasswordStrength("ALLLOWERCASE1!")).toBeNull();
  });

  it("rejects overly long passwords", () => {
    expect(validatePasswordStrength("A1!" + "a".repeat(200))).toMatch(/at most 200/);
  });

  it("matches the zod schema rule used on forms", async () => {
    const { newPasswordSchema } = await import("@/lib/validation/schemas");
    for (const candidate of ["short", "alllowercaseletters", "AllLowercase1", "WeakPassword123!", "A1!" + "a".repeat(200)]) {
      expect(newPasswordSchema.safeParse(candidate).success).toBe(validatePasswordStrength(candidate) === null);
    }
  });
});
