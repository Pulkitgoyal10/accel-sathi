import "server-only";
import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

/** The subset of Redis the cache needs. Upstash implements it; tests pass a fake. */
export interface CacheRedis {
  get(key: string): Promise<unknown>;
  set(key: string, value: string, opts?: { ex?: number; px?: number; nx?: boolean }): Promise<unknown>;
  del(...keys: string[]): Promise<unknown>;
  sadd(key: string, ...members: string[]): Promise<unknown>;
  smembers(key: string): Promise<string[]>;
  expire(key: string, seconds: number): Promise<unknown>;
  /** Used by the AI daily cap. Without it the cap is counted in memory. */
  incr?(key: string): Promise<number>;
  ping(): Promise<unknown>;
}

let client: Redis | undefined;
let override: CacheRedis | null | undefined;

/** ONE Upstash client per instance. Returns null when Redis is not configured. */
export function getRedis(): CacheRedis | null {
  if (override !== undefined) return override;
  if (client) return client as unknown as CacheRedis;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  client = new Redis({ url, token });
  return client as unknown as CacheRedis;
}

const limiters = new Map<string, Ratelimit>();

/** One Ratelimit per category, reused across requests. Null when Redis is not configured. */
export function getRatelimit(category: string, max: number, windowSeconds = 60): Ratelimit | null {
  if (override !== undefined || !getRedis()) return null;
  const key = `${category}:${max}:${windowSeconds}`;
  let rl = limiters.get(key);
  if (!rl) {
    rl = new Ratelimit({
      redis: client as Redis,
      limiter: Ratelimit.slidingWindow(max, `${windowSeconds} s`),
      prefix: `sathi:rl:${category}`,
    });
    limiters.set(key, rl);
  }
  return rl;
}

/** Tests only: inject a fake (or null = "Redis down/unconfigured"); undefined restores the real one. */
export function _setRedisForTests(fake: CacheRedis | null | undefined): void {
  override = fake;
}
