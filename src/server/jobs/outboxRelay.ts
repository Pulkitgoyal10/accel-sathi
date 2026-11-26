import "server-only";
import { eq, inArray, sql } from "drizzle-orm";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { logSafe } from "../logSafe";
import { handleOutboxMessage, type OutboxMessage } from "./handlers";

export const BATCH_SIZE = 100;
/** A relay that dies leaves its rows claimed; after this long another may take them. */
export const LEASE_MS = 2 * 60 * 1000;
export const MAX_ATTEMPTS = 10;

/**
 * Claims unpublished rows in ONE statement (FOR UPDATE SKIP LOCKED), so two relays running at once
 * never get the same row. Neon has no interactive transaction, so the claim is a lease column.
 */
async function claim(db: AnyPgDb, now: Date): Promise<OutboxMessage[]> {
  const at = now.toISOString();
  const staleBefore = new Date(now.getTime() - LEASE_MS).toISOString();
  const result = (await db.execute(sql`update outbox set claimed_at = ${at}::timestamptz, attempts = attempts + 1
    where id in (
      select id from outbox
      where published_at is null and attempts < ${MAX_ATTEMPTS} and (claimed_at is null or claimed_at < ${staleBefore}::timestamptz)
      order by created_at, id limit ${BATCH_SIZE} for update skip locked
    )
    returning id, topic, payload, created_at`)) as unknown as { rows: (OutboxMessage & { created_at: string | Date })[] };
  return [...result.rows].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
}

export type OutboxHandler = (db: AnyPgDb, message: OutboxMessage, now: Date) => Promise<void>;

export async function relayOutbox(db: AnyPgDb, now = new Date(), handle: OutboxHandler = handleOutboxMessage) {
  const rows = await claim(db, now);
  const done: string[] = [];
  let failed = 0;
  for (const row of rows) {
    try {
      await handle(db, row, now);
      done.push(row.id);
    } catch (error) {
      failed++;
      logSafe.error("Handling an outbox message failed", error);
      // Released, so the next run tries again.
      await db.update(s.outbox).set({ claimedAt: null }).where(eq(s.outbox.id, row.id));
    }
  }
  if (done.length) await db.update(s.outbox).set({ publishedAt: now }).where(inArray(s.outbox.id, done));
  return { published: done.length, failed };
}
