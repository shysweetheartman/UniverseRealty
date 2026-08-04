import { describe, expect, it } from "vitest";
import { hashPassword, readSession, signSession, verifyPassword } from "@/lib/auth";

const USER_ID = "clx0000000000000000000000";

describe("passwords", () => {
  it("round-trips a password and rejects the wrong one", () => {
    const stored = hashPassword("correct horse battery");
    expect(verifyPassword("correct horse battery", stored)).toBe(true);
    expect(verifyPassword("wrong horse battery", stored)).toBe(false);
  });

  it("salts every hash", () => {
    expect(hashPassword("same")).not.toBe(hashPassword("same"));
  });

  it("rejects malformed stored hashes", () => {
    expect(verifyPassword("x", "")).toBe(false);
    expect(verifyPassword("x", "no-separator")).toBe(false);
  });
});

describe("session tokens", () => {
  it("round-trips the user id", () => {
    expect(readSession(signSession(USER_ID))).toBe(USER_ID);
  });

  it("rejects tampering with the user id or the expiry", () => {
    const token = signSession(USER_ID);
    const [, expiresAt, signature] = token.split(".");
    expect(readSession(`attacker.${expiresAt}.${signature}`)).toBeNull();
    expect(
      readSession(`${USER_ID}.${Number(expiresAt) + 86400_000}.${signature}`),
    ).toBeNull();
    expect(readSession(`${USER_ID}.${expiresAt}.${"0".repeat(64)}`)).toBeNull();
  });

  it("rejects garbage and missing tokens", () => {
    expect(readSession(undefined)).toBeNull();
    expect(readSession("")).toBeNull();
    expect(readSession(USER_ID)).toBeNull();
    expect(readSession(`${USER_ID}.signature`)).toBeNull();
  });

  it("expires once the signed lifetime has elapsed", () => {
    const issuedAt = new Date("2200-01-01T00:00:00Z");
    const token = signSession(USER_ID, issuedAt);
    const almostExpired = new Date(issuedAt.getTime() + 29 * 86400_000);
    const expired = new Date(issuedAt.getTime() + 31 * 86400_000);
    expect(readSession(token, almostExpired)).toBe(USER_ID);
    expect(readSession(token, expired)).toBeNull();
  });
});
