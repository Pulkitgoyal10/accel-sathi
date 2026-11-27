import "server-only";
import { auditHash, GENESIS_HASH, type AuditFields } from "./audit";
import * as s from "./db/schema";
import type { AnyPgDb } from "./db/types";

export type ChainRow = AuditFields & { id: string; prevHash: string; hash: string };
export interface ChainCheck {
  intact: boolean;
  entries: number;
  firstBadId?: string;
}

/**
 * Walks the chain by its links, not by dates (demo rows are dated around DEMO_TODAY, live rows by
 * the real clock). A row is bad when its own fields no longer give its hash. A row the walk cannot
 * reach means an earlier one was removed or relinked.
 */
export function checkChain(rows: ChainRow[]): ChainCheck {
  const byPrev = new Map(rows.map((r) => [r.prevHash, r]));
  const reached = new Set<string>();
  let prev = GENESIS_HASH;
  for (let row = byPrev.get(prev); row && !reached.has(row.id); row = byPrev.get(prev)) {
    if (row.hash !== auditHash(prev, row)) return { intact: false, entries: rows.length, firstBadId: row.id };
    reached.add(row.id);
    prev = row.hash;
  }
  if (reached.size === rows.length) return { intact: true, entries: rows.length };
  const orphan = rows.filter((r) => !reached.has(r.id)).sort((a, b) => a.at.getTime() - b.at.getTime() || a.id.localeCompare(b.id))[0];
  return { intact: false, entries: rows.length, firstBadId: orphan.id };
}

export async function verifyAuditLog(db: AnyPgDb): Promise<ChainCheck> {
  return checkChain(await db.select().from(s.auditLog));
}
