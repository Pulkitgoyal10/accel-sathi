import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { auditHash, GENESIS_HASH } from "./audit";
import * as s from "./db/schema";
import type { AnyPgDb } from "./db/types";

const ATTEMPTS = 8;

/**
 * The newest link: the row no other row points back to. Dates cannot be used, because demo rows are
 * dated around DEMO_TODAY and live rows by the real clock.
 */
async function tailHash(db: AnyPgDb): Promise<string> {
  const [tail] = await db
    .select({ hash: s.auditLog.hash })
    .from(s.auditLog)
    .where(sql`not exists (select 1 from audit_log as next where next.prev_hash = ${s.auditLog.hash})`)
    .orderBy(sql`${s.auditLog.at} desc`)
    .limit(1);
  return tail?.hash ?? GENESIS_HASH;
}

/**
 * Adds one entry to the hash chain. The unique prev_hash index lets only one writer extend a given
 * link; the loser reads the new tail and tries again. Entries must carry no personal data.
 */
export async function appendAudit(db: AnyPgDb, entry: { actor: string; action: string; target?: string | null }, now = new Date()): Promise<void> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const prevHash = await tailHash(db);
    const fields = { at: now, actor: entry.actor, action: entry.action, target: entry.target ?? null };
    const added = await db
      .insert(s.auditLog)
      .values({ id: `aud_${randomUUID()}`, ...fields, prevHash, hash: auditHash(prevHash, fields) })
      .onConflictDoNothing()
      .returning({ id: s.auditLog.id });
    if (added.length > 0) return;
  }
  throw new Error("Could not extend the audit chain");
}
