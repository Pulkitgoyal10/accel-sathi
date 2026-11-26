/** Browser side of /api/cart, plus the instant (optimistic) edit of the cached cart and its undo. */
import { cartProfileSchema, cartResponseSchema, type CartData, type CartError, type CartOp, type CartProfile, type CartRequest } from "@/lib/cartContract";
import { readSavedProfile } from "@/lib/savedProfile";

const KNOWN: readonly CartError[] = ["CART_FULL", "UNKNOWN_PRODUCT", "NOT_IN_CART", "SIGN_IN_REQUIRED", "CONSENT_REQUIRED"];

export class CartRequestError extends Error {
  constructor(readonly code: CartError) {
    super(code);
  }
}

/** The business answers of this tab, if any. They choose quantities and eligibility, never a price. */
export function currentCartProfile(): CartProfile | undefined {
  const parsed = cartProfileSchema.safeParse({ gstinStatus: null, ...readSavedProfile() });
  return parsed.success ? parsed.data : undefined;
}

export async function postCart(body: Omit<CartRequest, "profile">, signal?: AbortSignal): Promise<CartData> {
  const res = await fetch("/api/cart", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, profile: currentCartProfile() }),
    cache: "no-store",
    signal,
  });
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const code = (json as { code?: unknown } | null)?.code;
    throw new CartRequestError(KNOWN.find((k) => k === code) ?? "UNAVAILABLE");
  }
  const parsed = cartResponseSchema.safeParse(json);
  if (!parsed.success) throw new CartRequestError("UNAVAILABLE");
  return parsed.data;
}

export interface CartEdit {
  op: Exclude<CartOp, "view">;
  productId: string;
  productName: string;
  /** Products this add pushes out of its slot, so the screen can show that at once. */
  replaces?: string[];
}

export const EMPTY_CART: CartData = {
  ok: true,
  items: [],
  saved: [],
  basis: "default",
  priced: null,
  account: { signedIn: false, canSaveForLater: false },
};

/** Only membership changes here. Prices are never worked out in the browser: they wait for the server. */
export function applyEdit(cart: CartData, edit: CartEdit): CartData {
  const { op, productId, productName, replaces = [] } = edit;
  const items = cart.items.filter((id) => id !== productId && !replaces.includes(id));
  const saved = cart.saved.filter((s) => s.productId !== productId);
  if (op === "add" || op === "move_to_cart") return { ...cart, items: [...items, productId], saved };
  if (op === "save_for_later") return { ...cart, items, saved: [...saved, { productId, productName }] };
  return { ...cart, items, saved };
}

/**
 * Takes back one failed edit from whatever the cache holds now, leaving other edits alone.
 * `before` is the cart as it was when the edit was applied.
 */
export function undoEdit(now: CartData, before: CartData, edit: CartEdit): CartData {
  const touched = new Set([edit.productId, ...(edit.replaces ?? [])]);
  const restore = <T,>(current: T[], old: T[], idOf: (x: T) => string): T[] => {
    const out = current.filter((x) => !touched.has(idOf(x)));
    old.forEach((x, i) => {
      if (touched.has(idOf(x))) out.splice(Math.min(i, out.length), 0, x);
    });
    return out;
  };
  return { ...now, items: restore(now.items, before.items, (id) => id), saved: restore(now.saved, before.saved, (s) => s.productId) };
}
