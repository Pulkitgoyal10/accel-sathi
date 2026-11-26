/**
 * Carries the products added on /products into the journey, using sessionStorage only.
 * Nothing leaves the browser tab until the advisor request is made.
 */

export const JOURNEY_STATE_KEY = "accel_sathi_journey_state_v1";
export const BROWSE_PICK_KEY = "accel_sathi_browse_pick_v1";

export interface BrowsePick {
  productId: string;
  productName: string;
}

const PRODUCT_ID = /^P\d{2}$/;
const MAX_STORED = 5;

/** Fired in this tab whenever the picks change, so the cart badge and cards stay in step. */
export const PICKS_EVENT = "accel:picks-changed";

function announce(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PICKS_EVENT));
}

function toPick(value: unknown): BrowsePick | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { productId, productName } = value as Partial<BrowsePick>;
  if (typeof productId !== "string" || !PRODUCT_ID.test(productId) || typeof productName !== "string") return undefined;
  return { productId, productName: productName.slice(0, 80) };
}

/** Stores the bundle picks. It does not touch the journey (see startJourneyWithPicks). */
export function saveBrowsePicks(picks: readonly BrowsePick[]): void {
  try {
    if (picks.length === 0) sessionStorage.removeItem(BROWSE_PICK_KEY);
    else sessionStorage.setItem(BROWSE_PICK_KEY, JSON.stringify(picks.slice(0, MAX_STORED)));
  } catch {
    // Storage unavailable: the journey simply starts without picks.
  }
  announce();
}

/** New picks need a new price, so the journey restarts at S1. */
export function startJourneyWithPicks(picks: readonly BrowsePick[]): void {
  saveBrowsePicks(picks);
  try {
    sessionStorage.removeItem(JOURNEY_STATE_KEY);
  } catch {
    // Ignore.
  }
}

export function readBrowsePicks(): BrowsePick[] {
  try {
    const raw = sessionStorage.getItem(BROWSE_PICK_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    return list.map(toPick).filter((p): p is BrowsePick => p !== undefined).slice(0, MAX_STORED);
  } catch {
    return []; // Ignore corrupt storage.
  }
}

export function clearBrowsePick(): void {
  try {
    sessionStorage.removeItem(BROWSE_PICK_KEY);
  } catch {
    // Ignore.
  }
  announce();
}
