/**
 * Browser-tab journey state helpers (E1). sessionStorage only: nothing here leaves the tab.
 */
import { BROWSE_PICK_KEY, JOURNEY_STATE_KEY, startJourneyWithPicks, type BrowsePick } from "@/lib/browsePick";
import { ORDER_KEY_STORAGE } from "@/lib/orderKey";

export const ORDER_STORAGE_KEY = "accel_sathi_order";
export const CONSENT_TOKEN_KEY = "accel_sathi_consent_token";
export const NAV_START_OVER_EVENT = "accel:journey-start-over";
export const NAV_BACK_EVENT = "accel:journey-back";

const JOURNEY_KEYS = [
  JOURNEY_STATE_KEY,
  BROWSE_PICK_KEY,
  ORDER_STORAGE_KEY,
  ORDER_KEY_STORAGE,
  CONSENT_TOKEN_KEY,
  "accel_sathi_advisor_answers",
];

/** Forgets the whole journey: answers, consent token and any order in this tab. */
export function clearJourneyStorage(): void {
  try {
    for (const k of JOURNEY_KEYS) sessionStorage.removeItem(k);
  } catch {
    // Storage unavailable: nothing to clear.
  }
}

/** Starts a price journey for these picks. After an order the old journey is locked, so it is cleared. */
export function beginPriceJourney(picks: readonly BrowsePick[]): void {
  if (hasStoredOrder()) clearJourneyStorage();
  startJourneyWithPicks(picks);
}

export function hasStoredOrder(): boolean {
  try {
    const raw = sessionStorage.getItem(ORDER_STORAGE_KEY);
    if (!raw) return false;
    const parsed: unknown = JSON.parse(raw);
    return !!parsed && typeof parsed === "object" && typeof (parsed as { orderId?: unknown }).orderId === "string";
  } catch {
    return false;
  }
}

/** The furthest step with saved progress (1-5), or undefined when the tab has none. */
export function readSavedProgress(): number | undefined {
  try {
    const raw = sessionStorage.getItem(JOURNEY_STATE_KEY);
    if (!raw) return undefined;
    const s = JSON.parse(raw) as {
      gstinData?: unknown; advisorResult?: unknown; quoteSelection?: unknown; kycSummary?: unknown;
    };
    if (!s.gstinData) return undefined;
    if (!s.advisorResult) return 2;
    if (!s.quoteSelection) return 3;
    if (!s.kycSummary) return 4;
    return 5;
  } catch {
    return undefined;
  }
}
