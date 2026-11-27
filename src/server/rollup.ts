import { sql } from "drizzle-orm";
import type { AnyPgDb } from "./db/types";

/**
 * The funnel rollup: counts events per day, stage and segment into daily_funnel_stats.
 * Idempotent (upsert). The /impact page reads the rollup, never the raw events.
 * Only events with the given `source` are counted, and the rollup rows carry that source,
 * so seeded events produce seeded rows that `demo:reset` removes.
 */
export async function rollupFunnel(db: AnyPgDb, source: string, sinceDay = "0000-00-00"): Promise<void> {
  await db.execute(sql`
    insert into daily_funnel_stats (id, day, stage, count, segment, source)
    select md5(d.day || ':' || d.stage || ':' || d.segment), d.day, d.stage, d.n, d.segment, ${source}
    from (
      select to_char(at at time zone 'UTC', 'YYYY-MM-DD') as day,
             name as stage,
             coalesce(props->>'segment', 'all') as segment,
             count(*)::int as n
      from events
      where source = ${source} and to_char(at at time zone 'UTC', 'YYYY-MM-DD') >= ${sinceDay}
      group by 1, 2, 3
    ) d
    on conflict (day, stage, segment) do update set count = excluded.count
  `);
}

/**
 * The scheduled refresh: today and the 3 days before it, from live events. The window is rebuilt,
 * so events removed by a withdrawn consent also leave the counts.
 */
export async function rollupRecent(db: AnyPgDb, now = new Date()): Promise<{ since: string }> {
  const since = new Date(now.getTime() - 3 * 86_400_000).toISOString().slice(0, 10);
  await db.execute(sql`delete from daily_funnel_stats where source = 'live' and day >= ${since}`);
  await rollupFunnel(db, "live", since);
  return { since };
}
