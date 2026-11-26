// @vitest-environment node
import { createHash } from "node:crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { sql } from "drizzle-orm";
import { verifyChain } from "../../src/server/audit";
import * as schema from "../../src/server/db/schema";
import { resetSeeded, seedAll } from "../../scripts/seed/load";
import { clearRedis, warmRedis, type WarmRedis } from "../../scripts/seed/redis-warm";
import { seedFresh, rowsOf, type Seeded } from "./helpers";

let s: Seeded;
beforeAll(async () => {
  s = await seedFresh();
}, 120_000);
afterAll(() => s?.close());

const WITH_SOURCE = [
  "users", "business_profiles", "consents", "saved_quotes", "orders", "order_items", "order_events", "payments",
  "notifications", "kyc_cases", "handoffs", "events", "daily_funnel_stats", "audit_log",
];
const COLLECTIONS = ["product_content", "doc_extractions", "offers", "nudge_rules", "notification_templates", "sim_runs"];

describe("every seeded row is labelled", () => {
  it("Postgres: source = 'seed' on every row", async () => {
    for (const t of WITH_SOURCE) {
      const r = await rowsOf(s, `select count(*)::int as n, count(*) filter (where source <> 'seed')::int as other from ${t}`);
      expect(Number(r[0].n), t).toBeGreaterThan(0);
      expect(Number(r[0].other), t).toBe(0);
    }
  });
  it("MongoDB: source = 'seed' on every document", async () => {
    for (const c of COLLECTIONS) {
      expect(await s.mongo.collection(c).countDocuments({ source: { $ne: "seed" } }), c).toBe(0);
      expect(await s.mongo.collection(c).countDocuments(), c).toBeGreaterThan(0);
    }
  });
});

describe("audit log", () => {
  it("the hash chain is valid, and tampering is detected", async () => {
    const rows = (await rowsOf(s, "select at, actor, action, target, prev_hash, hash from audit_log order by at, id")).map((r) => ({
      at: new Date(String(r.at)),
      actor: String(r.actor),
      action: String(r.action),
      target: (r.target as string | null) ?? null,
      prevHash: String(r.prev_hash),
      hash: String(r.hash),
    }));
    expect(rows.length).toBeGreaterThan(10);
    expect(verifyChain(rows)).toBe(true);
    rows[3] = { ...rows[3], action: "kyc.tampered" };
    expect(verifyChain(rows)).toBe(false);
  });
});

describe("seeding is idempotent and demo:reset restores the exact state", () => {
  const fp = async () =>
    Object.fromEntries(
      await Promise.all(
        WITH_SOURCE.map(async (t) => [t, createHash("sha256").update(JSON.stringify(await rowsOf(s, `select * from ${t} order by id`))).digest("hex")] as const)
      )
    );

  it("running the seed twice changes nothing", async () => {
    const before = await fp();
    await seedAll({ pg: s.pg.db as never, mongo: s.mongo, world: s.world });
    expect(await fp()).toEqual(before);
  }, 120_000);

  it("reset removes seeded rows only, then re-seeding restores the same data", async () => {
    // A live (non-seed) row must survive the reset.
    await s.pg.db.insert(schema.users).values({ id: "usr_live_1", email: "live-hash@pii.invalid", emailHash: "live-hash" });
    const before = await fp();
    await resetSeeded(s.pg.db as never, s.mongo);
    for (const t of WITH_SOURCE) expect(Number((await rowsOf(s, `select count(*)::int as n from ${t} where source = 'seed'`))[0].n), t).toBe(0);
    expect(Number((await rowsOf(s, "select count(*)::int as n from users where id = 'usr_live_1'"))[0].n)).toBe(1);
    expect(await s.mongo.collection("product_content").countDocuments()).toBe(0);
    await seedAll({ pg: s.pg.db as never, mongo: s.mongo, world: s.world });
    expect(await fp()).toEqual(before);
    await s.pg.db.execute(sql`delete from users where id = 'usr_live_1'`);
  }, 120_000);
});

describe("redis warm-up and clear", () => {
  function fake() {
    const kv = new Map<string, unknown>();
    const r: WarmRedis & { kv: Map<string, unknown> } = {
      kv,
      async del(...k) { k.forEach((x) => kv.delete(x)); return k.length; },
      async zadd(k, ...e) { kv.set(k, e); return e.length; },
      async rpush(k, ...i) { kv.set(k, i); return i.length; },
      async expire() { return 1; },
      async scan(_c, o) {
        const re = new RegExp(`^${o.match.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);
        return [0, [...kv.keys()].filter((x) => re.test(x))];
      },
    };
    return r;
  }

  it("fills sathi:pop:<segment> and a feed of at most 50, newest first", async () => {
    const r = fake();
    const out = await warmRedis(r, s.world.cfg, s.world.orderMeta);
    expect(out.feed).toBeLessThanOrEqual(50);
    expect(out.feed).toBeGreaterThan(0);
    const feed = r.kv.get("sathi:feed") as string[];
    const ts = feed.map((x) => JSON.parse(x).ts as string);
    expect([...ts].sort().reverse()).toEqual(ts);
    for (const f of feed) expect(JSON.parse(f).productIds.every((p: string) => /^P\d\d$/.test(p))).toBe(true);
  });

  it("clear removes pop, feed and cache keys, and nothing else", async () => {
    const r = fake();
    await warmRedis(r, s.world.cfg, s.world.orderMeta);
    r.kv.set("cache:product:P01:en", 1);
    r.kv.set("sathi:rl:lookups:abc", 1);
    await clearRedis(r);
    expect([...r.kv.keys()]).toEqual(["sathi:rl:lookups:abc"]);
  });
});
