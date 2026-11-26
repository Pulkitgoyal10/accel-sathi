import "server-only";
import { priceCart } from "@/domain/cart";
import { GUEST_FLOOR_PROFILE } from "@/domain/productPage";
import type { CartProfile } from "@/lib/cartContract";
import { getCatalogue, getProductById } from "../data";
import { bundleOutcomes } from "../decisionTrace";
import { issueQuoteToken, SIGNED_PRICE_MODE } from "../quoteIntegrity";

/** A signed quote for the cart's priced lines. Undefined when nothing in the cart can be ordered. */
export async function reviewQuoteToken(items: readonly string[], profile: CartProfile | undefined, traceId: string) {
  const used = profile ?? GUEST_FLOOR_PROFILE;
  const priced = priceCart(items, used, getCatalogue(), SIGNED_PRICE_MODE);
  if (!priced) return undefined;
  const catalogue = priced.bundle.items.map((i) => getProductById(i.productId)).filter((p) => p !== null);
  return issueQuoteToken(priced.bundle, used, bundleOutcomes(priced.bundle, used, catalogue), traceId);
}
