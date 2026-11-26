import "server-only";

import { z } from "zod";
import { logSafe } from "./logSafe";

/**
 * Live demand signal: which products were ordered, per segment. No person, business or
 * location data ever enters this module. The schema below is the allowlist.
 */

export const DEMAND_SEGMENTS = ["micro", "prof", "multi", "mfg"] as const;
export type DemandSegment = (typeof DEMAND_SEGMENTS)[number];

export const DemandEventSchema = z
  .object({
    segment: z.enum(DEMAND_SEGMENTS),
    productIds: z.array(z.string().regex(/^P\d\d$/)).min(1).max(25),
    ts: z.string().datetime(),
  })
  .strict();
export type DemandEvent = z.infer<typeof DemandEventSchema>;

export function isDemandSegment(value: unknown): value is DemandSegment {
  return typeof value === "string" && (DEMAND_SEGMENTS as readonly string[]).includes(value);
}

const FEED_KEY = "sathi:feed";
const popKey = (segment: DemandSegment) => `sathi:pop:${segment}`;
const FEED_MAX = 50;
/**
 * "Today" counters (all segments), keyed by the IST calendar date of the order. Only recordOrder
 * writes them: the seed warm-up never does, so they count orders really placed in this app.
 */
const dayKey = (day: string) => `sathi:pop:day:${day}`;
const DAY_TTL_SECONDS = 48 * 60 * 60;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
export const istDay = (at: Date) => new Date(at.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
const TTL_SECONDS = 7 * 24 * 60 * 60;
const WRITE_TIMEOUT_MS = 800;
const READ_TIMEOUT_MS = 600;
const POPULARITY_CACHE_MS = 10_000;

// ── In-memory fallback (per instance; kept on globalThis so dev hot-reload keeps it) ──
interface MemoryState {
  pop: Record<string, Record<string, number>>;
  feed: string[];
  cache: Map<string, { at: number; value: Record<string, number> }>;
}
const g = globalThis as unknown as { __sathiDemand?: MemoryState };
function mem(): MemoryState {
  if (!g.__sathiDemand) g.__sathiDemand = { pop: {}, feed: [], cache: new Map() };
  return g.__sathiDemand;
}

/** Test helper: clears the in-memory store and the popularity cache. */
export function _resetDemandMemory(): void {
  g.__sathiDemand = { pop: {}, feed: [], cache: new Map() };
}

// ── Upstash (lazy, one client per instance) ──
type RedisClient = import("@upstash/redis").Redis;
let redisPromise: Promise<RedisClient> | null = null;

export function hasUpstash(): boolean {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

export function getRedis(): Promise<RedisClient> {
  if (!redisPromise) {
    redisPromise = import("@upstash/redis").then(
      ({ Redis }) =>
        new Redis({
          url: process.env.UPSTASH_REDIS_REST_URL as string,
          token: process.env.UPSTASH_REDIS_REST_TOKEN as string,
        })
    );
  }
  return redisPromise;
}

export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("demand-signal timeout")), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/** Where the signal is stored: shared Redis, or this instance's memory. */
export function demandSource(): "redis" | "memory" {
  return hasUpstash() ? "redis" : "memory";
}

/**
 * Records one order. Never throws: an order must not fail because of this.
 * Returns true when the event was stored.
 */
export async function recordOrder(input: unknown): Promise<boolean> {
  try {
    const parsed = DemandEventSchema.safeParse(input);
    if (!parsed.success) {
      logSafe.warn("demandSignal: event rejected by schema");
      return false;
    }
    // Rebuild from the parsed fields only, with each product counted once.
    const event: DemandEvent = {
      segment: parsed.data.segment,
      productIds: [...new Set(parsed.data.productIds)],
      ts: parsed.data.ts,
    };
    const json = JSON.stringify(event);
    const day = istDay(new Date(event.ts));

    if (hasUpstash()) {
      const redis = await getRedis();
      const pipe = redis.pipeline();
      for (const id of event.productIds) pipe.zincrby(popKey(event.segment), 1, id);
      for (const id of event.productIds) pipe.zincrby(dayKey(day), 1, id);
      pipe.expire(dayKey(day), DAY_TTL_SECONDS);
      pipe.lpush(FEED_KEY, json);
      pipe.ltrim(FEED_KEY, 0, FEED_MAX - 1);
      pipe.expire(popKey(event.segment), TTL_SECONDS);
      pipe.expire(FEED_KEY, TTL_SECONDS);
      await withTimeout(pipe.exec(), WRITE_TIMEOUT_MS);
    } else {
      const m = mem();
      const bucket = (m.pop[event.segment] ??= {});
      for (const id of event.productIds) bucket[id] = (bucket[id] ?? 0) + 1;
      const today = (m.pop[`day:${day}`] ??= {});
      for (const id of event.productIds) today[id] = (today[id] ?? 0) + 1;
      m.cache.delete(`day:${day}`);
      m.feed.unshift(json);
      m.feed.length = Math.min(m.feed.length, FEED_MAX);
      m.cache.delete(event.segment);
    }
    return true;
  } catch (err) {
    logSafe.warn("demandSignal: record failed", { reason: err instanceof Error ? err.message : "unknown" });
    return false;
  }
}

/** Reads one counter set. Empty on any error. Cached ~10 s. */
async function readCounts(cacheKey: string, redisKey: string): Promise<Record<string, number>> {
  try {
    const m = mem();
    const cached = m.cache.get(cacheKey);
    if (cached && Date.now() - cached.at < POPULARITY_CACHE_MS) return cached.value;

    let value: Record<string, number> = {};
    if (hasUpstash()) {
      const redis = await getRedis();
      const rows = await withTimeout(
        redis.zrange<(string | number)[]>(redisKey, 0, -1, { withScores: true }),
        READ_TIMEOUT_MS
      );
      for (let i = 0; i + 1 < rows.length; i += 2) {
        const id = String(rows[i]);
        const score = Number(rows[i + 1]);
        if (/^P\d\d$/.test(id) && Number.isFinite(score)) value[id] = score;
      }
    } else {
      value = { ...(m.pop[cacheKey] ?? {}) };
    }
    m.cache.set(cacheKey, { at: Date.now(), value });
    return value;
  } catch (err) {
    logSafe.warn("demandSignal: popularity read failed", { reason: err instanceof Error ? err.message : "unknown" });
    return {};
  }
}

/** Order counts per productId for one segment. Empty on any error. Cached ~10 s. */
export async function getPopularity(segment: string | undefined): Promise<Record<string, number>> {
  if (!isDemandSegment(segment)) return {};
  return readCounts(segment, popKey(segment));
}

/** Orders placed today (IST), per productId, across all segments. */
export async function getTodayCounts(now: Date = new Date()): Promise<Record<string, number>> {
  const day = istDay(now);
  return readCounts(`day:${day}`, dayKey(day));
}

/** Newest first. Every returned event is re-validated, so a bad stored row is dropped. */
export async function getFeed(limit = 20): Promise<DemandEvent[]> {
  const n = Math.max(1, Math.min(limit, FEED_MAX));
  try {
    let raw: unknown[];
    if (hasUpstash()) {
      const redis = await getRedis();
      raw = await withTimeout(redis.lrange(FEED_KEY, 0, n - 1), READ_TIMEOUT_MS);
    } else {
      raw = mem().feed.slice(0, n);
    }
    const events: DemandEvent[] = [];
    for (const item of raw) {
      try {
        const obj = typeof item === "string" ? JSON.parse(item) : item;
        const parsed = DemandEventSchema.safeParse(obj);
        if (parsed.success) events.push(parsed.data);
      } catch {
        // skip unreadable row
      }
    }
    return events;
  } catch (err) {
    logSafe.warn("demandSignal: feed read failed", { reason: err instanceof Error ? err.message : "unknown" });
    return [];
  }
}

/** Test helper: the raw serialised events as stored in memory. */
export function _rawMemoryFeed(): string[] {
  return [...mem().feed];
}
