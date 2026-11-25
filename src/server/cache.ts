import "server-only";
import { getRedis } from "./redis";

/**
 * Cache-aside helper (blueprint §4): Redis first, else load, then set.
 * - Stampede lock: SET NX PX 3000; waiters retry 50 ms x 10, then load themselves.
 * - Tags: each tag has a Redis set of keys, so invalidate(tag) deletes them all.
 * - If Redis is unconfigured or erroring, an in-memory store with single-flight loading is used.
 * Never use for prices, auth, payments, orders or /verify.
 */
const LOCK_MS = 3000;
const WAIT_MS = 50;
const WAIT_TRIES = 10;
const TAG_SET_TTL_S = 24 * 60 * 60;

export interface CacheOptions {
  tags?: string[];
}

const stats = { hits: 0, misses: 0, fallbacks: 0, loads: 0 };

export function getCacheStats() {
  const total = stats.hits + stats.misses;
  return { ...stats, hitRate: total === 0 ? null : stats.hits / total };
}

// ---- in-memory fallback ----
interface MemEntry {
  value: unknown;
  expires: number;
}
const mem = new Map<string, MemEntry>();
const memTags = new Map<string, Set<string>>();
const inflight = new Map<string, Promise<unknown>>();

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const tagKey = (tag: string) => `tag:${tag}`;
const lockKey = (key: string) => `lock:${key}`;

function memTag(key: string, tags: string[]) {
  for (const t of tags) {
    let s = memTags.get(t);
    if (!s) memTags.set(t, (s = new Set()));
    s.add(key);
  }
}

async function viaMemory<T>(key: string, ttl: number, loader: () => Promise<T>, tags: string[]): Promise<T> {
  const hit = mem.get(key);
  if (hit && hit.expires > Date.now()) {
    stats.hits++;
    return hit.value as T;
  }
  stats.misses++;
  const existing = inflight.get(key);
  if (existing) return existing as Promise<T>; // single-flight: concurrent misses share one load
  const p = (async () => {
    stats.loads++;
    const value = await loader();
    mem.set(key, { value, expires: Date.now() + ttl * 1000 });
    memTag(key, tags);
    return value;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

// ---- redis ----
function decode(raw: unknown): { v: unknown } | null {
  if (raw === null || raw === undefined) return null;
  try {
    const o = typeof raw === "string" ? JSON.parse(raw) : raw; // Upstash may auto-parse
    return o && typeof o === "object" && "v" in o ? (o as { v: unknown }) : null;
  } catch {
    return null;
  }
}

/** Marks an error thrown by the caller's loader, so it is not mistaken for a Redis failure. */
class LoaderError {
  constructor(public cause: unknown) {}
}

export async function cached<T>(
  key: string,
  ttlSeconds: number,
  loader: () => Promise<T>,
  opts: CacheOptions = {}
): Promise<T> {
  const tags = opts.tags ?? [];
  const redis = getRedis();
  if (!redis) return viaMemory(key, ttlSeconds, loader, tags);
  const load = async (): Promise<T> => {
    try {
      return await loader();
    } catch (e) {
      throw new LoaderError(e);
    }
  };

  try {
    const first = decode(await redis.get(key));
    if (first) {
      stats.hits++;
      return first.v as T;
    }
    stats.misses++;

    const gotLock = (await redis.set(lockKey(key), "1", { nx: true, px: LOCK_MS })) !== null;
    if (!gotLock) {
      for (let i = 0; i < WAIT_TRIES; i++) {
        await sleep(WAIT_MS);
        const again = decode(await redis.get(key));
        if (again) return again.v as T;
      }
      // The lock holder is slow or died: load ourselves, without caching a second copy.
      stats.loads++;
      return await load();
    }

    try {
      stats.loads++;
      const value = await load();
      await redis.set(key, JSON.stringify({ v: value }), { ex: ttlSeconds });
      for (const t of tags) {
        await redis.sadd(tagKey(t), key);
        await redis.expire(tagKey(t), Math.max(TAG_SET_TTL_S, ttlSeconds));
      }
      return value;
    } finally {
      await redis.del(lockKey(key)).catch(() => undefined);
    }
  } catch (err) {
    if (err instanceof LoaderError) throw err.cause;
    stats.fallbacks++;
    return viaMemory(key, ttlSeconds, loader, tags);
  }
}

/** Delete every key registered under a tag (Redis and memory). Best effort on Redis errors. */
export async function invalidate(tag: string): Promise<number> {
  let n = 0;
  const keys = memTags.get(tag);
  if (keys) {
    for (const k of keys) if (mem.delete(k)) n++;
    memTags.delete(tag);
  }
  const redis = getRedis();
  if (redis) {
    try {
      const members = await redis.smembers(tagKey(tag));
      if (members.length > 0) await redis.del(...members);
      await redis.del(tagKey(tag));
      n += members.length;
    } catch {
      // Redis down: nothing more to delete there, and its keys expire by TTL.
    }
  }
  return n;
}

export function _resetCacheForTests(): void {
  mem.clear();
  memTags.clear();
  inflight.clear();
  stats.hits = stats.misses = stats.fallbacks = stats.loads = 0;
}
