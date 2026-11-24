/**
 * Carries a product picked on /browse into the journey, using sessionStorage only.
 * Nothing leaves the browser tab until the advisor request is made.
 */

export const JOURNEY_STATE_KEY = "accel_sathi_journey_state_v1";
export const BROWSE_PICK_KEY = "accel_sathi_browse_pick_v1";

export interface BrowsePick {
  productId: string;
  productName: string;
}

const PRODUCT_ID = /^P\d{2}$/;

export function saveBrowsePick(pick: BrowsePick): void {
  try {
    sessionStorage.setItem(BROWSE_PICK_KEY, JSON.stringify(pick));
    // A new pick starts a fresh journey at S1.
    sessionStorage.removeItem(JOURNEY_STATE_KEY);
  } catch {
    // Storage unavailable: the journey simply starts without a pick.
  }
}

export function readBrowsePick(): BrowsePick | undefined {
  try {
    const raw = sessionStorage.getItem(BROWSE_PICK_KEY);
    if (!raw) return undefined;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed && typeof parsed === "object" &&
      typeof (parsed as BrowsePick).productId === "string" &&
      PRODUCT_ID.test((parsed as BrowsePick).productId) &&
      typeof (parsed as BrowsePick).productName === "string"
    ) {
      const { productId, productName } = parsed as BrowsePick;
      return { productId, productName: productName.slice(0, 80) };
    }
  } catch {
    // Ignore corrupt storage.
  }
  return undefined;
}

export function clearBrowsePick(): void {
  try {
    sessionStorage.removeItem(BROWSE_PICK_KEY);
  } catch {
    // Ignore.
  }
}
