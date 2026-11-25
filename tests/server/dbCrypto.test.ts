// @vitest-environment node
import { describe, it, expect } from "vitest";
import { encryptPII, decryptPII, hashLookup, parseKey } from "../../src/server/db/crypto";
import { TEST_PII_KEY } from "../helpers/pg";

describe("encryptPII / decryptPII", () => {
  it("round-trips", () => {
    const enc = encryptPII("+919876543210", TEST_PII_KEY);
    expect(decryptPII(enc, TEST_PII_KEY)).toBe("+919876543210");
  });
  it("does not contain the plaintext and uses a fresh IV each time", () => {
    const a = encryptPII("a@b.in", TEST_PII_KEY);
    const b = encryptPII("a@b.in", TEST_PII_KEY);
    expect(a).not.toContain("a@b.in");
    expect(a).not.toBe(b);
  });
  it("rejects tampering", () => {
    const parts = encryptPII("secret", TEST_PII_KEY).split(".");
    const ct = Buffer.from(parts[3], "base64url");
    ct[0] ^= 1;
    parts[3] = ct.toString("base64url");
    expect(() => decryptPII(parts.join("."), TEST_PII_KEY)).toThrow();
  });
  it("rejects the wrong key and malformed payloads", () => {
    const enc = encryptPII("secret", TEST_PII_KEY);
    expect(() => decryptPII(enc, Buffer.alloc(32, 9))).toThrow();
    expect(() => decryptPII("garbage", TEST_PII_KEY)).toThrow();
  });
  it("reads the key from PII_ENC_KEY and fails closed when absent", () => {
    const prev = process.env.PII_ENC_KEY;
    try {
      delete process.env.PII_ENC_KEY;
      expect(() => encryptPII("x")).toThrow(/PII_ENC_KEY/);
      process.env.PII_ENC_KEY = TEST_PII_KEY.toString("hex");
      expect(decryptPII(encryptPII("x"))).toBe("x");
      process.env.PII_ENC_KEY = "short";
      expect(() => encryptPII("x")).toThrow();
    } finally {
      if (prev === undefined) delete process.env.PII_ENC_KEY;
      else process.env.PII_ENC_KEY = prev;
    }
  });
  it("parseKey accepts base64 and hex of 32 bytes", () => {
    expect(parseKey(TEST_PII_KEY.toString("base64")).equals(TEST_PII_KEY)).toBe(true);
    expect(parseKey(TEST_PII_KEY.toString("hex")).equals(TEST_PII_KEY)).toBe(true);
  });
});

describe("hashLookup", () => {
  it("is deterministic, keyed and not the plaintext", () => {
    const h = hashLookup("+919876543210", TEST_PII_KEY);
    expect(h).toBe(hashLookup("+919876543210", TEST_PII_KEY));
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toBe(hashLookup("+919876543211", TEST_PII_KEY));
    expect(h).not.toBe(hashLookup("+919876543210", Buffer.alloc(32, 9)));
  });
});

describe("encryptPII with a fixed IV (seed data only)", () => {
  it("is deterministic for the same IV and still decrypts", () => {
    const iv = Buffer.alloc(12, 3);
    const a = encryptPII("x@demo.test", TEST_PII_KEY, iv);
    expect(a).toBe(encryptPII("x@demo.test", TEST_PII_KEY, iv));
    expect(decryptPII(a, TEST_PII_KEY)).toBe("x@demo.test");
  });
  it("rejects an IV of the wrong length", () => {
    expect(() => encryptPII("x", TEST_PII_KEY, Buffer.alloc(8))).toThrow(/IV/);
  });
});
