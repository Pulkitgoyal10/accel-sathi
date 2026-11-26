import "server-only";
import { eq, like } from "drizzle-orm";
import { appendAudit } from "../auditLog";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { clearNudgeCooldowns } from "../nudges/service";
import { logSafe } from "../logSafe";
import { removeExtractions } from "./extractions";
import { forUser } from "./forUser";

/**
 * A real, hard delete of everything held about one user. The database driver has no interactive
 * transaction, so every step is safe to run again and the user row goes LAST: if anything fails, the
 * account is still there and signed in, and deleting again finishes the job.
 *
 * Every table with a user_id column must be handled here (tests/security/account.test.ts checks).
 * Orders, handoffs and events would only lose their user_id on a cascade, so they are deleted
 * explicitly. Order items, order events, payments and cart items cascade with their parents.
 */
export async function deleteAccount(db: AnyPgDb, userId: string): Promise<void> {
  const mine = forUser(db, userId);
  const user = await mine.user();
  if (!user) return;

  // 1. Mongo first, while Postgres still knows which cases are this user's. A failure stops here.
  await removeExtractions((await mine.kycCases()).map((c) => c.id));

  // 2. Cache keys.
  await clearNudgeCooldowns(userId);

  // 3. Postgres.
  for (const table of [
    s.events,
    s.handoffs,
    s.orders,
    s.kycCases,
    s.notifications,
    s.pushSubscriptions,
    s.carts,
    s.savedQuotes,
    s.journeyStates,
    s.businessProfiles,
    s.consents,
  ]) {
    await db.delete(table).where(eq(table.userId, userId));
  }
  // One-time codes are keyed by the stand-in address ("sign-in-otp-<address>").
  await db.delete(s.verifications).where(like(s.verifications.identifier, `%${user.email}`));
  await db.delete(s.accounts).where(eq(s.accounts.userId, userId));
  await db.delete(s.sessions).where(eq(s.sessions.userId, userId));
  await db.delete(s.users).where(eq(s.users.id, userId));

  // 4. The record that a deletion happened. No user ID, contact or anything else about who it was.
  try {
    await appendAudit(db, { actor: "user", action: "account.delete" });
  } catch (error) {
    // The data is already gone; saying the deletion failed would be false.
    logSafe.error("Audit entry for an account deletion failed", error);
  }
}
