import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";

export const ACCOUNT_CONSENT_VERSION = "v1";
type Purpose = (typeof s.CONSENT_PURPOSES)[number];

/** The newest ledger row decides: granted and not withdrawn. */
export async function hasConsent(db: AnyPgDb, userId: string, purpose: Purpose): Promise<boolean> {
  const [row] = await db
    .select()
    .from(s.consents)
    .where(and(eq(s.consents.userId, userId), eq(s.consents.purpose, purpose)))
    .orderBy(desc(s.consents.createdAt))
    .limit(1);
  return !!row && row.granted && !row.withdrawnAt;
}

/** Appends a grant to the ledger, unless one is already in force. */
export async function grantConsent(db: AnyPgDb, userId: string, purpose: Purpose): Promise<void> {
  if (await hasConsent(db, userId, purpose)) return;
  await db.insert(s.consents).values({ id: `con_${randomUUID()}`, userId, purpose, granted: true, version: ACCOUNT_CONSENT_VERSION });
}
