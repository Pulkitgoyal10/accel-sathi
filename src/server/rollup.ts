import { sql } from "drizzle-orm";
import type { AnyPgDb } from "./db/types";

/**
 * The funnel rollup: counts events per day, stage and segment into daily_funnel_stats.
 * Idempotent (upsert). The /impact page reads the rollup, never the raw events.
 * Only events with the given `source` are counted, and the rollup rows carry that source,
 * so seeded events produce seeded rows that `demo:reset` removes.
 */
export async function rollupFunnel(db: AnyPgDb, source: string): Promise<void> {
  await db.execute(sql`
    insert into daily_funnel_stats (id, day, stage, count, segment, source)
    select md5(d.day || ':' || d.stage || ':' || d.segment), d.day, d.stage, d.n, d.segment, ${source}
    from (
      select to_char(at at time zone 'UTC', 'YYYY-MM-DD') as day,
             name as stage,
             coalesce(props->>'segment', 'all') as segment,
             count(*)::int as n
      from events
      where source = ${source}
      group by 1, 2, 3
    ) d
    on conflict (day, stage, segment) do update set count = excluded.count
  `);
}
