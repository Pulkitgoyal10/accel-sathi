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

/**
 * POSTs an order with this tab's attempt key. The server binds a key to the request body
 * (R3): if the owner changed the quote or the billing choice after an attempt the server
 * already recorded, the old key answers 409 IDEMPOTENCY_KEY_REUSED. That is a new order
 * attempt, so the key is dropped and the request is sent once more with a fresh key.
 * The key is cleared after a successful order.
 */
export async function postOrder<T extends object>(body: unknown): Promise<{ res: Response; json: T }> {
  const send = async () => {
    const res = await fetch("/api/order", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": getOrderAttemptKey() },
      body: JSON.stringify(body),
    });
    return { res, json: (await res.json()) as T };
  };
  const field = (json: T, name: string): unknown => (json as Record<string, unknown>)[name];
  let out = await send();
  if (out.res.status === 409 && field(out.json, "code") === "IDEMPOTENCY_KEY_REUSED") {
    clearOrderAttemptKey();
    out = await send();
  }
  if (out.res.ok && field(out.json, "ok") === true) clearOrderAttemptKey();
  return out;
}
