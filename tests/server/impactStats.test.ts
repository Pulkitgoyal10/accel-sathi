// @vitest-environment node
/** V8b: the deployment panel's counts come straight from the rollup, orders and payments. */
import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/pg";
import * as s from "../../src/server/db/schema";
import { readImpactStats } from "../../src/server/impactStats";
import { impactStatsSchema } from "../../src/lib/impactContract";

describe("readImpactStats", () => {
  it("sums the seeded rollup by day and segment, and keeps today's live steps apart", async () => {
    const { db, close } = await createTestDb();
    const row = (id: string, day: string, stage: string, n: number, segment: string, source: string) => ({ id, day, stage, count: n, segment, source });
    await db.insert(s.dailyFunnelStats).values([
      row("1", "2026-07-01", "landing", 100, "micro", "seed"),
      row("2", "2026-07-01", "landing", 50, "prof", "seed"),
      row("3", "2026-07-01", "live", 9, "micro", "seed"),
      row("4", "2026-07-01", "quote", 40, "micro", "seed"),
      row("5", "2026-11-27", "quote", 2, "micro", "live"),
      row("6", "2026-11-26", "quote", 7, "micro", "live"),
    ]);
    const stats = await readImpactStats(db as never, new Date("2026-11-27T10:00:00Z"));
    expect(impactStatsSchema.safeParse({ ok: true, ...stats }).success).toBe(true);
    expect(stats.seeded.daily).toEqual([{ day: "2026-07-01", landing: 150, live: 9 }]);
    expect(stats.seeded.segments).toEqual([
      { segment: "micro", landing: 100, live: 9 },
      { segment: "prof", landing: 50, live: 0 },
    ]);
    expect(stats.liveToday).toEqual([{ stage: "quote", count: 2 }]);
    expect(stats.liveOrdersToday).toBe(0);
    expect(stats.boundaryDay).toBe("2026-06-01");
    await close();
  }, 60_000);
});
