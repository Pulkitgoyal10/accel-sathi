import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

/**
 * PII at rest. AES-256-GCM for values we must show again (phone, email);
 * HMAC-SHA256 for lookup. Key: PII_ENC_KEY (32 bytes, base64 or 64 hex chars).
 * Never log keys or plaintext.
 */
const PREFIX = "v1";

export function parseKey(raw: string): Buffer {
  const trimmed = raw.trim();
  const buf = /^[0-9a-fA-F]{64}$/.test(trimmed) ? Buffer.from(trimmed, "hex") : Buffer.from(trimmed, "base64");
  if (buf.length !== 32) throw new Error("PII_ENC_KEY must be 32 bytes (base64 or 64 hex chars)");
  return buf;
}

function resolveKey(key?: Buffer): Buffer {
  if (key) return key;
  const raw = process.env.PII_ENC_KEY;
  if (!raw) throw new Error("PII_ENC_KEY is not set (see plan/v2/SETUP_ACCOUNTS.md)");
  return parseKey(raw);
}

/**
 * Returns "v1.<iv>.<tag>.<ciphertext>" (base64url parts). A fresh random IV per call unless one is passed.
 * Passing an IV is for deterministic SEED data only (synthetic values, reproducible rows); never for live PII.
 */
export function encryptPII(plaintext: string, key?: Buffer, iv: Buffer = randomBytes(12)): string {
  const k = resolveKey(key);
  if (iv.length !== 12) throw new Error("IV must be 12 bytes");
  const cipher = createCipheriv("aes-256-gcm", k, iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv.toString("base64url"), tag.toString("base64url"), ct.toString("base64url")].join(".");
}

export function decryptPII(payload: string, key?: Buffer): string {
  const k = resolveKey(key);
  const parts = payload.split(".");
  if (parts.length !== 4 || parts[0] !== PREFIX) throw new Error("Invalid encrypted payload");
  const decipher = createDecipheriv("aes-256-gcm", k, Buffer.from(parts[1], "base64url"));
  decipher.setAuthTag(Buffer.from(parts[2], "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(parts[3], "base64url")), decipher.final()]).toString("utf8");
}

/** Tamper seal (hex) for a stored record. A separate derived key, so a lookup hash can never pass as a seal. */
export function sealRecord(canonical: string, key?: Buffer): string {
  const sealKey = createHmac("sha256", resolveKey(key)).update("accel-sathi:record-seal:v1").digest();
  return createHmac("sha256", sealKey).update(canonical).digest("hex");
}

/** Deterministic lookup hash (hex). The HMAC key is derived from the encryption key with a label. */
export function hashLookup(value: string, key?: Buffer): string {
  const k = resolveKey(key);
  const hmacKey = createHmac("sha256", k).update("accel-sathi:lookup-hash:v1").digest();
  return createHmac("sha256", hmacKey).update(value).digest("hex");
}
