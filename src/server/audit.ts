import { createHash } from "node:crypto";

/** Hash-chained, tamper-evident audit log. Each row's hash covers the previous row's hash. */
export const GENESIS_HASH = "0".repeat(64);

export interface AuditFields {
  at: Date;
  actor: string;
  action: string;
  target: string | null;
}

export function auditHash(prevHash: string, e: AuditFields): string {
  return createHash("sha256")
    .update([prevHash, e.at.toISOString(), e.actor, e.action, e.target ?? ""].join("|"))
    .digest("hex");
}

/** True when every row's prev_hash is the previous row's hash and every hash recomputes. Rows in order. */
export function verifyChain(rows: Array<AuditFields & { prevHash: string; hash: string }>): boolean {
  let prev = GENESIS_HASH;
  for (const r of rows) {
    if (r.prevHash !== prev || r.hash !== auditHash(prev, r)) return false;
    prev = r.hash;
  }
  return true;
}
