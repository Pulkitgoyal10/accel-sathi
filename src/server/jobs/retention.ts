import "server-only";
import { sql } from "drizzle-orm";
import { deleteAccount } from "../account/deleteAccount";
import type { AnyPgDb } from "../db/types";

export const ANONYMOUS_IDLE_DAYS = 30;

/**
 * Hard-deletes anonymous users with no activity for 30 days. Signed-in accounts and seeded rows are
 * never touched. Document extractions expire on their own (Mongo TTL index).
 */
export async function runRetention(db: AnyPgDb, now = new Date()) {
  const cutoff = new Date(now.getTime() - ANONYMOUS_IDLE_DAYS * 86_400_000).toISOString();
  const result = (await db.execute(sql`select id from users
    where is_anonymous = true and source = 'live' and updated_at < ${cutoff}::timestamptz
    and not exists (select 1 from sessions where sessions.user_id = users.id and sessions.updated_at >= ${cutoff}::timestamptz)
    limit 100`)) as unknown as { rows: { id: string }[] };
  for (const { id } of result.rows) await deleteAccount(db, id);
  return { deleted: result.rows.length };
}
