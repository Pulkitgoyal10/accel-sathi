/**
 * src/domain/browse.ts
 * GST-free quick browse: which catalogue products can be offered to a business
 * with no GSTIN, decided by the registry's own R_GSTIN rule (never a product-ID list).
 * Pure TypeScript. Zero I/O.
 */

import type { Product } from "./catalogue";
import type { BusinessProfile } from "./eligibility";
import { getRule } from "./rules";

export interface BrowseProduct {
  productId: string;
  productName: string;
  category: string;
  description: string;
  unit: string;
  priceMinInrPerMonth: number;
  priceMaxInrPerMonth: number;
  typicalInstallDays: number;
  /** Present only on products that need a GSTIN: R_GSTIN's own reason text. */
  gstinRuleId?: string;
  gstinReason?: string;
}

export interface BrowseSplit {
  total: number;
  available: BrowseProduct[];
  needGstin: BrowseProduct[];
}

function toBrowse(p: Product): BrowseProduct {
  return {
    productId: p.productId,
    productName: p.productName,
    category: p.category,
    description: p.description,
    unit: p.unit,
    priceMinInrPerMonth: p.priceMinInrPerMonth,
    priceMaxInrPerMonth: p.priceMaxInrPerMonth,
    typicalInstallDays: p.typicalInstallDays,
  };
}

/**
 * Splits the catalogue by the R_GSTIN rule for a business without a GSTIN.
 * R_GSTIN reads only hasGstin and gstinStatus, so those are the only profile fields supplied.
 */
export function splitByGstin(catalogue: readonly Product[]): BrowseSplit {
  const rule = getRule("R_GSTIN");
  if (!rule?.run) throw new Error("R_GSTIN rule is missing from the registry");

  // Cast is deliberate: browsing has no city, staff or site count, and R_GSTIN never reads them.
  const noGstin = { hasGstin: false } as BusinessProfile;

  const available: BrowseProduct[] = [];
  const needGstin: BrowseProduct[] = [];
  for (const product of catalogue) {
    const verdict = rule.run(product, noGstin);
    if (!verdict || verdict.passed) {
      available.push(toBrowse(product));
    } else {
      needGstin.push({ ...toBrowse(product), gstinRuleId: rule.id, gstinReason: verdict.message });
    }
  }
  return { total: catalogue.length, available, needGstin };
}

/**
 * Combines a category-mode bundle with products the user picked while browsing.
 * A pick replaces any bundle item in the same slot, so the bundle never holds two substitutes.
 * Returns the explicit product-ID list for buildBundle's productIds mode
 * (dependency auto-add still runs there).
 */
export function mergePickedProducts(
  bundleProductIds: readonly string[],
  pickedProductIds: readonly string[],
  catalogue: readonly Product[]
): string[] {
  const byId = new Map(catalogue.map((p) => [p.productId, p]));
  const picked = Array.from(new Set(pickedProductIds)).filter((id) => byId.has(id));
  if (picked.length === 0) return [...bundleProductIds];

  const pickedSlots = new Set(picked.map((id) => byId.get(id)!.slot));
  const kept = bundleProductIds.filter((id) => {
    const p = byId.get(id);
    return p !== undefined && !pickedSlots.has(p.slot) && !picked.includes(id);
  });
  return [...kept, ...picked];
}
