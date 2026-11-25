import type { SeedConfig } from "./config";
import { DAY_MS } from "./config";
import type { OrderMeta } from "./orders";

/** The Redis commands the warm-up needs. Upstash implements them; tests pass a fake. */
export interface WarmRedis {
  del(...keys: string[]): Promise<unknown>;
  zadd(key: string, ...entries: { score: number; member: string }[]): Promise<unknown>;
  rpush(key: string, ...items: string[]): Promise<unknown>;
  expire(key: string, seconds: number): Promise<unknown>;
  scan(cursor: string | number, opts: { match: string; count: number }): Promise<[string | number, string[]]>;
}

const POP = (segment: string) => `sathi:pop:${segment}`;
const FEED = "sathi:feed";
const TTL = 7 * 24 * 60 * 60;
const SEGMENTS = ["micro", "prof", "multi", "mfg"];

/**
 * sathi:pop:<segment>: product counts from the last 7 days of seeded orders (same shape recordOrder writes).
 * sathi:feed: the latest 50 order events, newest first. Cache keys are cleared, never pre-filled.
 */
export async function warmRedis(redis: WarmRedis, cfg: SeedConfig, orders: OrderMeta[]): Promise<{ popKeys: number; feed: number }> {
  const since = cfg.today.getTime() - 6 * DAY_MS;
  const recent = orders.filter((o) => o.status !== "CANCELLED" && o.createdAt.getTime() >= since);

  let popKeys = 0;
  for (const seg of SEGMENTS) {
    const counts = new Map<string, number>();
    for (const o of recent.filter((x) => x.profile.segment === seg))
      for (const it of o.priced.items) counts.set(it.productId, (counts.get(it.productId) ?? 0) + 1);
    await redis.del(POP(seg));
    if (counts.size === 0) continue;
    await redis.zadd(POP(seg), ...[...counts].map(([member, score]) => ({ score, member })));
    await redis.expire(POP(seg), TTL);
    popKeys++;
  }

  const latest = [...recent].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 50);
  await redis.del(FEED);
  if (latest.length > 0) {
    await redis.rpush(
      FEED,
      ...latest.map((o) => JSON.stringify({ segment: o.profile.segment, productIds: [...new Set(o.priced.items.map((i) => i.productId))], ts: o.createdAt.toISOString() }))
    );
    await redis.expire(FEED, TTL);
  }
  return { popKeys, feed: latest.length };
}

/** Deletes the demand-signal keys and every cache:* key. Used by demo:reset. */
export async function clearRedis(redis: WarmRedis): Promise<number> {
  let deleted = 0;
  for (const match of ["sathi:pop:*", "sathi:feed", "cache:*"]) {
    let cursor: string | number = 0;
    do {
      const [next, keys] = await redis.scan(cursor, { match, count: 200 });
      cursor = next;
      if (keys.length) {
        await redis.del(...keys);
        deleted += keys.length;
      }
    } while (String(cursor) !== "0");
  }
  return deleted;
}
