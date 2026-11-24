/**
 * Idempotency key for one order attempt. Generated once, kept in sessionStorage so a retry
 * after a dropped connection reuses it, and cleared once the order succeeds.
 */
export const ORDER_KEY_STORAGE = "accel_sathi_order_key";

function uuidV4(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function getOrderAttemptKey(): string {
  try {
    const existing = sessionStorage.getItem(ORDER_KEY_STORAGE);
    if (existing) return existing;
    const fresh = uuidV4();
    sessionStorage.setItem(ORDER_KEY_STORAGE, fresh);
    return fresh;
  } catch {
    return uuidV4(); // storage blocked: still unique per attempt, just not reused on retry
  }
}

export function clearOrderAttemptKey(): void {
  try {
    sessionStorage.removeItem(ORDER_KEY_STORAGE);
  } catch {
    // nothing to clear
  }
}
