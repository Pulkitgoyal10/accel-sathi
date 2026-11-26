import "server-only";
import { appendConsent, hasConsent, type Purpose } from "../auth/consent";
import { CONSENT_KEYS, type ConsentKey } from "@/lib/accountContract";
import type { AnyPgDb } from "../db/types";
import { clearNudgeCooldowns } from "../nudges/service";
import { forUser } from "./forUser";

/** The consents that have a switch. */
export async function consentStates(db: AnyPgDb, userId: string): Promise<Record<ConsentKey, boolean>> {
  const states = await Promise.all(CONSENT_KEYS.map(async (p) => [p, await hasConsent(db, userId, p)] as const));
  return Object.fromEntries(states) as Record<ConsentKey, boolean>;
}

/**
 * Switches a consent on or off. The ledger gains a row; nothing in it is edited. Switching one off
 * also removes what was kept only because of it ("no consent, no storage"). The removal runs even if
 * the consent was already off, so a half-finished removal can simply be retried.
 */
export async function setConsent(db: AnyPgDb, userId: string, purpose: Purpose, granted: boolean): Promise<void> {
  await appendConsent(db, userId, purpose, granted);
  if (granted) return;
  const mine = forUser(db, userId);
  if (purpose === "save_progress") {
    await mine.removeSavedProgress();
    await clearNudgeCooldowns(userId);
  } else if (purpose === "analytics") await mine.removeEvents();
  else if (purpose === "notifications") {
    await mine.removePushSubscriptions();
    await mine.removeNotices("kyc_%");
  } else if (purpose === "marketing") await mine.removeNotices("offer_%");
}
