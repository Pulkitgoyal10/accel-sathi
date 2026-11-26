import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";

export const ACCOUNT_CONSENT_VERSION = "v1";
export type Purpose = (typeof s.CONSENT_PURPOSES)[number];

async function newest(db: AnyPgDb, userId: string, purpose: Purpose) {
  const [row] = await db
    .select()
    .from(s.consents)
    .where(and(eq(s.consents.userId, userId), eq(s.consents.purpose, purpose)))
    .orderBy(desc(s.consents.createdAt))
    .limit(1);
  return row;
}

const inForce = (row: { granted: boolean; withdrawnAt: Date | null } | undefined) => !!row && row.granted && !row.withdrawnAt;

/** The newest ledger row decides: granted and not withdrawn. */
export async function hasConsent(db: AnyPgDb, userId: string, purpose: Purpose): Promise<boolean> {
  return inForce(await newest(db, userId, purpose));
}

/**
 * Records a change of mind as a NEW row: the ledger is append-only, so nothing is ever edited.
 * Times within one purpose strictly increase, so "the newest row" is never ambiguous.
 * Returns false when nothing changed.
 */
export async function appendConsent(db: AnyPgDb, userId: string, purpose: Purpose, granted: boolean, now = new Date()): Promise<boolean> {
  const last = await newest(db, userId, purpose);
  if (inForce(last) === granted) return false;
  const createdAt = last && last.createdAt >= now ? new Date(last.createdAt.getTime() + 1) : now;
  await db
    .insert(s.consents)
    .values({ id: `con_${randomUUID()}`, userId, purpose, granted, version: ACCOUNT_CONSENT_VERSION, createdAt });
  return true;
}

/** Appends a grant to the ledger, unless one is already in force. */
export async function grantConsent(db: AnyPgDb, userId: string, purpose: Purpose): Promise<void> {
  await appendConsent(db, userId, purpose, true);
}
