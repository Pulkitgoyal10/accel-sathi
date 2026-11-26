/**
 * src/domain/offerRules.ts
 * The offers that change a price. Each is a named, versioned rule written here and listed on /trust:
 * no campaign document can change a price. buildBundle applies them, so every quote, token, order
 * and /verify recompute agree. (The yearly discount is the separate rule in quote.ts.)
 * Pure TypeScript. Zero I/O.
 */

import type { Product } from "./catalogue";

export const OFFER_RULE_VERSION = "1.0.0";

export interface SetupWaiver {
  ruleId: "R_OFFER_WIFI";
  waivedSetupInr: number;
}

/** Slot-based, never a product ID. The waiver covers that product's own setup fee, nothing else. */
export const SETUP_WAIVER_RULES = [{ ruleId: "R_OFFER_WIFI" as const, slot: "wifi", demo: true }];

export function setupAfterOffers(product: Pick<Product, "slot">, feeInr: number): { setupInr: number; offer?: SetupWaiver } {
  const rule = SETUP_WAIVER_RULES.find((r) => r.slot === product.slot);
  if (!rule || feeInr <= 0) return { setupInr: feeInr };
  return { setupInr: 0, offer: { ruleId: rule.ruleId, waivedSetupInr: feeInr } };
}
