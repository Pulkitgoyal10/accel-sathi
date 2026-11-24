import "server-only";

import crypto from "node:crypto";
import { z } from "zod";
import { logSafe } from "./logSafe";
import { getRedis, hasUpstash, withTimeout } from "./demandSignal";

/**
 * Idempotency for POST /api/order. A repeated Idempotency-Key returns the stored response
 * instead of creating a second order. Only sha256(key) is a storage key; the raw key is
 * never stored or logged. Entries expire after 2 hours, the same life as a quote token (order tokens live 72 h).
 *
 * Body-bound (R3, R-7): each entry also stores sha256(canonical JSON of the validated body).
 * The same key with a different body is refused (409 IDEMPOTENCY_KEY_REUSED), so a key can
 * never replay an order for another request. The route verifies the consent and quote
 * tokens before it looks a key up, so a replay never skips those checks.
 */

export const IDEMPOTENCY_HEADER = "idempotency-key";
export const IDEMPOTENCY_TTL_SECONDS = 2 * 60 * 60;
const MAX_MEMORY_ENTRIES = 500;
const TIMEOUT_MS = 800;

/** UUID version 4 only. */
export const IdempotencyKeySchema = z.uuidv4();

/** The stored part of an order response (everything the client needs to resume). */
export interface StoredOrderResponse {
  ok: true;
  orderId: string;
  orderToken: string;
  tracker: unknown;
  /** Server-recomputed totals (R1). Optional so orders stored before R1 still replay. */
  monthlyTotalInr?: number;
  setupFeeInr?: number;
  contractMonths?: number;
  billing?: "monthly" | "yearly";
  trackerUrl: string;
}

export type KeyCheck = { ok: true; key: string | null } | { ok: false };

/** Reads and validates the header. Absent is fine (key is null); malformed is not. */
export function readIdempotencyKey(headers: Headers): KeyCheck {
  const raw = headers.get(IDEMPOTENCY_HEADER);
  if (raw === null) return { ok: true, key: null };
  const parsed = IdempotencyKeySchema.safeParse(raw.trim());
  return parsed.success ? { ok: true, key: parsed.data.toLowerCase() } : { ok: false };
}

const storageKey = (key: string) => `sathi:idem:${crypto.createHash("sha256").update(key).digest("hex")}`;

// ── Body hash ───────────────────────────────────────────────────────────────

/** JSON with object keys sorted at every level, so key order never changes the hash. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** sha256 (hex) of the canonical JSON of a validated request body. */
export function hashRequestBody(body: unknown): string {
  return crypto.createHash("sha256").update(canonicalJson(body)).digest("hex");
}

/** What a key maps to: the body it was first used with, and the order that body created. */
export interface StoredEntry {
  bodyHash: string;
  response: StoredOrderResponse;
}

// ── In-memory fallback (per instance; on globalThis so dev hot-reload keeps it) ──
const g = globalThis as unknown as { __sathiIdem?: Map<string, { exp: number; json: string }> };
function mem(): Map<string, { exp: number; json: string }> {
  if (!g.__sathiIdem) g.__sathiIdem = new Map();
  return g.__sathiIdem;
}

/** Test helper. */
export function _resetIdempotencyMemory(): void {
  g.__sathiIdem = new Map();
}

function isOrderResponse(obj: unknown): obj is StoredOrderResponse {
  return (
    !!obj && typeof obj === "object" &&
    typeof (obj as StoredOrderResponse).orderId === "string" &&
    typeof (obj as StoredOrderResponse).orderToken === "string"
  );
}

/**
 * Parses a stored entry. An entry written before R3 has no body hash; it gets an empty hash,
 * which never matches a real one, so such a key answers 409 rather than replay unchecked.
 */
function parseStored(raw: unknown): StoredEntry | null {
  try {
    const obj = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (obj && typeof obj === "object" && "bodyHash" in obj && "response" in obj) {
      const { bodyHash, response } = obj as { bodyHash: unknown; response: unknown };
      if (typeof bodyHash === "string" && isOrderResponse(response)) return { bodyHash, response };
      return null;
    }
    if (isOrderResponse(obj)) return { bodyHash: "", response: obj };
  } catch {
    // fall through
  }
  return null;
}

/** The stored entry for this key, or null. Never throws: on error the order just proceeds. */
export async function getStoredOrder(key: string): Promise<StoredEntry | null> {
  try {
    const k = storageKey(key);
    if (hasUpstash()) {
      const redis = await getRedis();
      return parseStored(await withTimeout(redis.get(k), TIMEOUT_MS));
    }
    const entry = mem().get(k);
    if (!entry) return null;
    if (entry.exp <= Date.now()) {
      mem().delete(k);
      return null;
    }
    return parseStored(entry.json);
  } catch (err) {
    logSafe.warn("idempotency: read failed", { reason: err instanceof Error ? err.message : "unknown" });
    return null;
  }
}

/**
 * Stores the entry only if the key is still unclaimed (SET NX).
 * Returns the entry that is now authoritative for the key: ours if we won, the earlier
 * one if a concurrent request with the same key got there first (the caller compares its
 * body hash). Null means the store was unavailable, so the caller keeps its own response.
 */
export async function claimOrder(
  key: string,
  entry: StoredEntry
): Promise<({ won: boolean } & StoredEntry) | null> {
  try {
    const k = storageKey(key);
    const json = JSON.stringify(entry);
    if (hasUpstash()) {
      const redis = await getRedis();
      const set = await withTimeout(redis.set(k, json, { nx: true, ex: IDEMPOTENCY_TTL_SECONDS }), TIMEOUT_MS);
      if (set === "OK") return { won: true, ...entry };
      const existing = await getStoredOrder(key);
      return existing ? { won: false, ...existing } : null;
    }
    const m = mem();
    const now = Date.now();
    for (const [mk, v] of m) if (v.exp <= now) m.delete(mk);
    const existing = m.get(k);
    if (existing) {
      const parsed = parseStored(existing.json);
      if (parsed) return { won: false, ...parsed };
    }
    if (m.size >= MAX_MEMORY_ENTRIES) m.delete(m.keys().next().value as string);
    m.set(k, { exp: now + IDEMPOTENCY_TTL_SECONDS * 1000, json });
    return { won: true, ...entry };
  } catch (err) {
    logSafe.warn("idempotency: store failed", { reason: err instanceof Error ? err.message : "unknown" });
    return null;
  }
}
