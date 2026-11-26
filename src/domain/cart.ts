/**
 * src/domain/cart.ts
 * The cart's decisions: what one cart may hold, how two carts merge, and its price. A cart is a
 * list of product IDs. Lines, quantities and totals always come from buildBundle + quote().
 * Pure TypeScript. Zero I/O.
 */

import {
  ADDON_SLOTS,
  addonCandidates,
  buildBundle,
  calculateQuantity,
  type AddonCandidate,
  type BundleResult,
  type LeadProfileWithDevices,
} from "./bundle";
import type { Product } from "./catalogue";
import { addPick } from "./listing";
import { quote, type QuoteResult } from "./quote";

export interface CartEntry {
  productId: string;
  qty: number;
  savedForLater: boolean;
}

/** Larger than any business the schemas accept, so calculateQuantity answers with its own cap. */
const LARGEST_PROFILE: LeadProfileWithDevices = {
  cityTier: 1,
  employeeCount: 1_000_000,
  numSites: 1_000_000,
  hasGstin: false,
};

/** A stored quantity is never below 1 nor above what the quantity rules would ever put in a quote. */
export function clampQuantity(product: Product, qty: number): number {
  const max = calculateQuantity(product, LARGEST_PROFILE);
  return Math.max(1, Math.min(max, Math.trunc(qty) || 1));
}

/** One entry per known product, quantities clamped. A product that is active anywhere stays active. */
export function normaliseEntries(entries: readonly CartEntry[], catalogue: readonly Product[]): CartEntry[] {
  const byId = new Map(catalogue.map((p) => [p.productId, p]));
  const out = new Map<string, CartEntry>();
  for (const entry of entries) {
    const product = byId.get(entry.productId);
    if (!product) continue;
    const have = out.get(entry.productId);
    out.set(entry.productId, {
      productId: entry.productId,
      qty: clampQuantity(product, Math.max(entry.qty, have?.qty ?? 0)),
      savedForLater: entry.savedForLater && (have?.savedForLater ?? true),
    });
  }
  return [...out.values()];
}

/**
 * Sign-in merge: everything from both carts, each product once. Nothing is dropped, so two
 * products of the same slot can both survive; the cart page shows them and the visitor decides.
 */
export function mergeCarts(account: readonly CartEntry[], guest: readonly CartEntry[], catalogue: readonly Product[]): CartEntry[] {
  return normaliseEntries([...account, ...guest], catalogue);
}

export const activeIds = (entries: readonly CartEntry[]) => entries.filter((e) => !e.savedForLater).map((e) => e.productId);

export type CartChange = "add" | "remove" | "save_for_later" | "move_to_cart";

export type CartChangeResult = { ok: true; entries: CartEntry[] } | { ok: false; code: "CART_FULL" | "UNKNOWN_PRODUCT" | "NOT_IN_CART" };

/**
 * Applies one change. Adding follows the same rule as the product pages (addPick): a product
 * replaces another of its slot, and the cart takes MAX_PICKS products. Moving a saved product back
 * never loses the one it replaces: that one is saved for later instead.
 */
export function changeCart(
  entries: readonly CartEntry[],
  change: CartChange,
  productId: string,
  profile: LeadProfileWithDevices,
  catalogue: Product[]
): CartChangeResult {
  const product = catalogue.find((p) => p.productId === productId);
  if (!product) return { ok: false, code: "UNKNOWN_PRODUCT" };
  const have = entries.find((e) => e.productId === productId);

  if (change === "remove") return { ok: true, entries: entries.filter((e) => e.productId !== productId) };
  if (change === "save_for_later") {
    if (!have) return { ok: false, code: "NOT_IN_CART" };
    return { ok: true, entries: entries.map((e) => (e === have ? { ...e, savedForLater: true } : e)) };
  }
  if (change === "move_to_cart" && !have) return { ok: false, code: "NOT_IN_CART" };
  if (have && !have.savedForLater) return { ok: true, entries: [...entries] };

  const before = activeIds(entries);
  const after = addPick(before, productId, catalogue);
  if (!after.includes(productId)) return { ok: false, code: "CART_FULL" };

  const replaced = new Set(before.filter((id) => !after.includes(id)));
  const kept = entries
    .filter((e) => e.productId !== productId && !(change === "add" && replaced.has(e.productId)))
    .map((e) => (replaced.has(e.productId) ? { ...e, savedForLater: true } : e));
  const qty = clampQuantity(product, calculateQuantity(product, profile));
  return { ok: true, entries: [...kept, { productId, qty, savedForLater: false }] };
}

export interface PricedCart {
  bundle: BundleResult;
  quote: QuoteResult;
  addons: AddonCandidate[];
}

/**
 * The only way a cart gets a price. Null for an empty cart: buildBundle without product IDs would
 * price the whole catalogue.
 */
export function priceCart(
  productIds: readonly string[],
  profile: LeadProfileWithDevices,
  catalogue: Product[],
  priceMode: "mid" | "min" | "max" = "mid"
): PricedCart | null {
  if (productIds.length === 0) return null;
  const bundle = buildBundle(profile, { productIds: [...productIds] }, { catalogue, priceMode });
  // No suggestion for a slot the bundle already fills: adding it would only swap products.
  const filled = new Set(bundle.items.map((i) => catalogue.find((p) => p.productId === i.productId)?.slot));
  const addons = addonCandidates(profile, bundle, catalogue, ADDON_SLOTS, priceMode).filter((a) => !filled.has(a.slot));
  return { bundle, quote: quote(bundle), addons };
}
