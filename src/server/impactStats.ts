import "server-only";

/** Reads the funnel rollup (never raw events) plus two counts from orders and payments. */
import { and, count, eq, gte, sql } from "drizzle-orm";
import * as s from "./db/schema";
import type { AnyPgDb } from "./db/types";
import { demoNow } from "./agent/now";
import type { ImpactStats } from "@/lib/impactContract";

const DAY_MS = 86_400_000;
/** The seed switches to the simulated "with Sathi" rates for the last 45 days (scripts/seed/config.ts). */
export const WITH_SATHI_DAYS = 45;

export async function readImpactStats(db: AnyPgDb, now = new Date()): Promise<Omit<ImpactStats, "ok">> {
  const t = s.dailyFunnelStats;
  const total = sql<number>`sum(${t.count})::int`;
  const seededOnly = and(eq(t.source, "seed"), sql`${t.stage} in ('landing', 'live')`);
  const today = now.toISOString().slice(0, 10);

  const [dailyRows, segmentRows, liveToday, payments, [orders]] = await Promise.all([
    db.select({ day: t.day, stage: t.stage, n: total }).from(t).where(seededOnly).groupBy(t.day, t.stage),
    db.select({ segment: t.segment, stage: t.stage, n: total }).from(t).where(seededOnly).groupBy(t.segment, t.stage),
    db.select({ stage: t.stage, count: total }).from(t).where(and(eq(t.source, "live"), eq(t.day, today))).groupBy(t.stage),
    db.select({ status: s.payments.status, source: s.payments.source, count: count() }).from(s.payments).groupBy(s.payments.status, s.payments.source),
    db.select({ n: count() }).from(s.orders).where(and(eq(s.orders.source, "live"), gte(s.orders.createdAt, new Date(`${today}T00:00:00Z`)))),
  ]);

  const pivot = <K extends string>(rows: Array<Record<K, string> & { stage: string; n: number }>, key: K) => {
    const out = new Map<string, { landing: number; live: number }>();
    for (const r of rows) {
      const entry = out.get(r[key]) ?? { landing: 0, live: 0 };
      if (r.stage === "landing" || r.stage === "live") entry[r.stage] = r.n;
      out.set(r[key], entry);
    }
    return [...out.entries()].sort(([a], [b]) => a.localeCompare(b));
  };

  return {
    boundaryDay: new Date(demoNow().getTime() - (WITH_SATHI_DAYS - 1) * DAY_MS).toISOString().slice(0, 10),
    seeded: {
      daily: pivot(dailyRows, "day").map(([day, v]) => ({ day, ...v })),
      segments: pivot(segmentRows, "segment").map(([segment, v]) => ({ segment, ...v })),
    },
    liveToday,
    liveOrdersToday: orders?.n ?? 0,
    payments,
  };
}
