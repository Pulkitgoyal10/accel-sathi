import { eq } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Db as MongoDb } from "mongodb";
import * as s from "../../src/server/db/schema";
import type { AnyPgDb } from "../../src/server/db/types";
import { collectionsFor } from "../../src/server/mongo/collections";
import { ensureIndexes } from "../../src/server/mongo/indexes";
import { rollupFunnel } from "../../src/server/rollup";
import { clearRedis, warmRedis, type WarmRedis } from "./redis-warm";
import type { World } from "./world";

export const BATCH = 500;
export type Log = (msg: string) => void;

/** Batched, idempotent insert (ON CONFLICT DO NOTHING), a few batches in flight at once. */
export async function insertBatched(db: AnyPgDb, table: PgTable, rows: Record<string, unknown>[], size = BATCH, concurrency = 4): Promise<number> {
  const chunks: Record<string, unknown>[][] = [];
  for (let i = 0; i < rows.length; i += size) chunks.push(rows.slice(i, i + size));
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, chunks.length) }, async () => {
      while (next < chunks.length) {
        const chunk = chunks[next++];
        await db.insert(table).values(chunk as never).onConflictDoNothing();
      }
    })
  );
  return rows.length;
}

export async function insertPostgres(db: AnyPgDb, w: World, log: Log = () => {}): Promise<void> {
  const steps: Array<[string, PgTable, unknown[]]> = [
    ["users", s.users, w.users],
    ["business_profiles", s.businessProfiles, w.businessProfiles],
    ["consents", s.consents, w.consents],
    ["saved_quotes", s.savedQuotes, w.savedQuotes],
    ["orders", s.orders, w.orders],
    ["order_items", s.orderItems, w.orderItems],
    ["order_events", s.orderEvents, w.orderEvents],
    ["payments", s.payments, w.payments],
    ["notifications", s.notifications, w.notifications],
    ["kyc_cases", s.kycCases, w.kycCases],
    ["handoffs", s.handoffs, w.handoffs],
    ["events", s.events, w.events],
    ["audit_log", s.auditLog, w.auditLog],
  ];
  for (const [name, table, rows] of steps) {
    const t0 = Date.now();
    await insertBatched(db, table, rows as Record<string, unknown>[]);
    log(`  ${name}: ${rows.length} rows (${Date.now() - t0} ms)`);
  }
  // daily_funnel_stats is never seeded directly: the real rollup job computes it from events.
  const t0 = Date.now();
  await rollupFunnel(db, "seed");
  log(`  daily_funnel_stats: rollup from events (${Date.now() - t0} ms)`);
}

export async function insertMongo(db: MongoDb, w: World, log: Log = () => {}): Promise<void> {
  await ensureIndexes(db);
  const c = collectionsFor(db);
  const m = w.mongo;
  const jobs: Array<[string, Promise<number>]> = [
    ["product_content", c.productContent.bulkUpsert("productId", m.productContent)],
    ["doc_extractions", c.docExtractions.bulkUpsert("caseId", m.docExtractions)],
    ["offers", c.offers.bulkUpsert("id", m.offers)],
    ["nudge_rules", c.nudgeRules.bulkUpsert("id", m.nudgeRules)],
    ["notification_templates", c.notificationTemplates.bulkUpsert("id", m.notificationTemplates)],
    ["sim_runs", c.simRuns.bulkUpsert("seed", m.simRuns)],
  ];
  for (const [name, job] of jobs) log(`  mongo ${name}: ${await job} docs`);
}

/** Delete every source='seed' row (children first), and every seeded Mongo document. */
export async function resetSeeded(db: AnyPgDb, mongo: MongoDb | null, log: Log = () => {}): Promise<void> {
  const order: PgTable[] = [
    s.auditLog, s.dailyFunnelStats, s.events, s.handoffs, s.kycCases, s.notifications, s.pushSubscriptions,
    s.payments, s.orderEvents, s.orderItems, s.orders, s.cartItems, s.carts, s.savedQuotes, s.consents,
    s.businessProfiles, s.journeyStates,
    s.users, // sessions and accounts of seeded users cascade with them
  ];
  for (const t of order) await db.delete(t).where(eq((t as unknown as { source: never }).source, "seed" as never));
  log("  postgres: seeded rows deleted");
  if (mongo) {
    const c = collectionsFor(mongo);
    for (const col of Object.values(c)) await col.raw.deleteMany({ source: "seed" } as never);
    log("  mongo: seeded documents deleted");
  }
}

export async function seedAll(opts: { pg: AnyPgDb; mongo: MongoDb | null; redis?: WarmRedis | null; world: World; log?: Log }) {
  const log = opts.log ?? (() => {});
  log("Postgres");
  await insertPostgres(opts.pg, opts.world, log);
  if (opts.mongo) {
    log("MongoDB");
    await insertMongo(opts.mongo, opts.world, log);
  }
  if (opts.redis) {
    const r = await warmRedis(opts.redis, opts.world.cfg, opts.world.orderMeta);
    log(`Redis: warmed ${r.popKeys} popularity sets and a feed of ${r.feed}`);
  } else log("Redis: skipped (UPSTASH_REDIS_REST_URL/TOKEN not set)");
}

export { clearRedis };
