// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { cached, invalidate, getCacheStats, _resetCacheForTests } from "../../src/server/cache";
import { _setRedisForTests, type CacheRedis } from "../../src/server/redis";

/** In-memory Redis fake with TTLs, NX and sets. Mimics Upstash (get returns parsed JSON). */
function fakeRedis(opts: { down?: boolean } = {}) {
  const kv = new Map<string, { v: string; exp: number | null }>();
  const sets = new Map<string, Set<string>>();
  const alive = (k: string) => {
    const e = kv.get(k);
    if (e && e.exp !== null && e.exp <= Date.now()) kv.delete(k);
    return kv.get(k);
  };
  const guard = () => {
    if (opts.down) throw new Error("redis down");
  };
  const r: CacheRedis & { kv: typeof kv } = {
    kv,
    async get(k) {
      guard();
      const e = alive(k);
      if (!e) return null;
      try {
        return JSON.parse(e.v);
      } catch {
        return e.v;
      }
    },
    async set(k, v, o) {
      guard();
      if (o?.nx && alive(k)) return null;
      const ms = o?.px ?? (o?.ex ? o.ex * 1000 : null);
      kv.set(k, { v, exp: ms ? Date.now() + ms : null });
      return "OK";
    },
    async del(...keys) {
      guard();
      let n = 0;
      for (const k of keys) {
        if (kv.delete(k)) n++;
        if (sets.delete(k)) n++;
      }
      return n;
    },
    async sadd(k, ...m) {
      guard();
      const s = sets.get(k) ?? new Set<string>();
      m.forEach((x) => s.add(x));
      sets.set(k, s);
      return m.length;
    },
    async smembers(k) {
      guard();
      return [...(sets.get(k) ?? [])];
    },
    async expire() {
      guard();
      return 1;
    },
    async ping() {
      guard();
      return "PONG";
    },
  };
  return r;
}

beforeEach(() => {
  _resetCacheForTests();
  _setRedisForTests(fakeRedis());
});
afterEach(() => {
  vi.useRealTimers();
  _setRedisForTests(undefined);
});

describe("cached() with Redis", () => {
  it("misses then hits, and counts both", async () => {
    const loader = vi.fn(async () => ({ n: 1 }));
    expect(await cached("k", 60, loader)).toEqual({ n: 1 });
    expect(await cached("k", 60, loader)).toEqual({ n: 1 });
    expect(loader).toHaveBeenCalledTimes(1);
    const s = getCacheStats();
    expect([s.hits, s.misses, s.hitRate]).toEqual([1, 1, 0.5]);
  });

  it("caches falsy values", async () => {
    const loader = vi.fn(async () => 0);
    await cached("zero", 60, loader);
    expect(await cached("zero", 60, loader)).toBe(0);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("expires after the TTL", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const loader = vi.fn(async () => "v");
    await cached("t", 10, loader);
    vi.setSystemTime(Date.now() + 9_000);
    await cached("t", 10, loader);
    expect(loader).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 2_000);
    await cached("t", 10, loader);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("stampede: 10 concurrent misses call the loader once", async () => {
    const loader = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 120));
      return "slow";
    });
    const out = await Promise.all(Array.from({ length: 10 }, () => cached("s", 60, loader)));
    expect(out).toEqual(Array(10).fill("slow"));
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("a waiter loads itself if the lock holder never finishes", async () => {
    const redis = fakeRedis();
    _setRedisForTests(redis);
    await redis.set("lock:stuck", "1", { nx: true, px: 3000 });
    const loader = vi.fn(async () => "own");
    expect(await cached("stuck", 60, loader)).toBe("own");
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("releases the lock and propagates a loader error without a second load", async () => {
    const redis = fakeRedis();
    _setRedisForTests(redis);
    const loader = vi.fn(async () => {
      throw new Error("boom");
    });
    await expect(cached("e", 60, loader)).rejects.toThrow("boom");
    expect(loader).toHaveBeenCalledTimes(1);
    expect(redis.kv.has("lock:e")).toBe(false);
  });

  it("invalidate(tag) deletes every key under the tag only", async () => {
    const la = vi.fn(async () => "a");
    const lb = vi.fn(async () => "b");
    const lc = vi.fn(async () => "c");
    await cached("pa", 60, la, { tags: ["product:1"] });
    await cached("pb", 60, lb, { tags: ["product:1", "list"] });
    await cached("pc", 60, lc, { tags: ["product:2"] });
    expect(await invalidate("product:1")).toBe(2);
    await cached("pa", 60, la, { tags: ["product:1"] });
    await cached("pb", 60, lb, { tags: ["product:1", "list"] });
    await cached("pc", 60, lc, { tags: ["product:2"] });
    expect([la, lb, lc].map((f) => f.mock.calls.length)).toEqual([2, 2, 1]);
  });
});

describe("fallback", () => {
  it("works when Redis is down (memory, loader once per key)", async () => {
    _setRedisForTests(fakeRedis({ down: true }));
    const loader = vi.fn(async () => "m");
    expect(await cached("d", 60, loader)).toBe("m");
    expect(await cached("d", 60, loader)).toBe("m");
    expect(loader).toHaveBeenCalledTimes(1);
    expect(getCacheStats().fallbacks).toBe(2); // each call tries Redis, then uses memory
  });

  it("works when Redis is not configured, with single-flight and tags", async () => {
    _setRedisForTests(null);
    const loader = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 50));
      return "x";
    });
    await Promise.all(Array.from({ length: 10 }, () => cached("u", 60, loader, { tags: ["t"] })));
    expect(loader).toHaveBeenCalledTimes(1);
    expect(await invalidate("t")).toBe(1);
    await cached("u", 60, loader, { tags: ["t"] });
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("invalidate does not throw when Redis is down", async () => {
    _setRedisForTests(fakeRedis({ down: true }));
    await expect(invalidate("anything")).resolves.toBeTypeOf("number");
  });
});
