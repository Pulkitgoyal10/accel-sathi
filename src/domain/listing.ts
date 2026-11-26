/**
 * src/domain/listing.ts
 * The /products listing decisions: which products a filter shows, and in which order.
 * Every filter comes from catalogue fields and the rule registry (never a product-ID list).
 * Pure TypeScript. Zero I/O.
 */

import { splitByGstin } from "./browse";
import { getProductMidPrice, type Product } from "./catalogue";
import { evaluate, type BusinessProfile } from "./eligibility";
import { rankAlternatives, segmentFitOf, type RankingInput } from "./ranking";

export const SORT_KEYS = ["fit", "price", "popular", "install"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export const INSTALL_LIMITS = [2, 5, 14] as const;

/** Monthly mid price bands in INR. `max` is exclusive. */
export const PRICE_BANDS = {
  under500: { min: 0, max: 500 },
  "500to2000": { min: 500, max: 2000 },
  from2000: { min: 2000, max: Number.POSITIVE_INFINITY },
} as const;
export type PriceBand = keyof typeof PRICE_BANDS;

/** The schema of /api/advisor allows this many picked products. */
export const MAX_PICKS = 5;

export interface ListingFilters {
  category: string | null;
  noGstinOnly: boolean;
  /** "Fits my business": the chosen segment, or null when the filter is off. */
  fitSegment: string | null;
  maxInstallDays: number | null;
  priceBand: PriceBand | null;
}

export const NO_FILTERS: ListingFilters = {
  category: null,
  noGstinOnly: false,
  fitSegment: null,
  maxInstallDays: null,
  priceBand: null,
};

/** Category names in catalogue order, each once. */
export function listingCategories(products: readonly Product[]): string[] {
  return [...new Set(products.map((p) => p.category))];
}

/**
 * "Fits my business": the product targets the segment (evaluate()'s fit score). With a saved
 * profile of that segment, products the eligibility rules exclude are also left out.
 */
export function fitsBusiness(product: Product, segment: string, savedProfile?: BusinessProfile): boolean {
  if (segmentFitOf(product, segment) !== 1) return false;
  if (!savedProfile || savedProfile.segment !== segment) return true;
  return evaluate(product, savedProfile).eligible;
}

export function filterListing(
  products: readonly Product[],
  filters: ListingFilters,
  savedProfile?: BusinessProfile
): Product[] {
  // "No GSTIN needed" is R_GSTIN's own verdict for a business without a GSTIN.
  const noGstinIds = filters.noGstinOnly ? new Set(splitByGstin(products).available.map((p) => p.productId)) : null;
  const band = filters.priceBand ? PRICE_BANDS[filters.priceBand] : null;

  return products.filter((p) => {
    if (filters.category && p.category !== filters.category) return false;
    if (noGstinIds && !noGstinIds.has(p.productId)) return false;
    if (filters.fitSegment && !fitsBusiness(p, filters.fitSegment, savedProfile)) return false;
    if (filters.maxInstallDays !== null && p.typicalInstallDays > filters.maxInstallDays) return false;
    if (band) {
      const mid = getProductMidPrice(p);
      if (mid < band.min || mid >= band.max) return false;
    }
    return true;
  });
}

export interface SortContext {
  /** Segment used by "Best fit". Undefined when we know nothing about the business. */
  segment?: string;
  /** Demand counts for that segment (a TOPSIS input). */
  segmentPopularity?: Record<string, number>;
  /** Orders placed today, per product ("Popular today"). */
  todayCounts?: Record<string, number>;
}

export function fitRankingInputs(products: readonly Product[], ctx: SortContext): RankingInput[] {
  return products.map((p) => ({
    productId: p.productId,
    productName: p.productName,
    price: getProductMidPrice(p),
    segmentFit: segmentFitOf(p, ctx.segment),
    installSpeed: p.typicalInstallDays,
    popularity: ctx.segmentPopularity?.[p.productId] ?? 0,
  }));
}

/** Returns a new array. Ties always end at productId, so the same input gives the same order. */
export function sortListing(products: readonly Product[], sort: SortKey, ctx: SortContext = {}): Product[] {
  const byId = (a: Product, b: Product) => a.productId.localeCompare(b.productId);

  if (sort === "fit") {
    const map = new Map(products.map((p) => [p.productId, p]));
    return rankAlternatives(fitRankingInputs(products, ctx)).map((r) => map.get(r.productId)!);
  }
  const price = (a: Product, b: Product) => getProductMidPrice(a) - getProductMidPrice(b);
  const compare: Record<Exclude<SortKey, "fit">, (a: Product, b: Product) => number> = {
    price: (a, b) => price(a, b) || byId(a, b),
    install: (a, b) => a.typicalInstallDays - b.typicalInstallDays || price(a, b) || byId(a, b),
    popular: (a, b) =>
      (ctx.todayCounts?.[b.productId] ?? 0) - (ctx.todayCounts?.[a.productId] ?? 0) || byId(a, b),
  };
  return [...products].sort(compare[sort]);
}

/**
 * Adds a product to the bundle picks. A pick replaces an earlier pick in the same slot
 * (substitutes), so the bundle never holds two of them. Returns the list unchanged when full.
 */
export function addPick(picks: readonly string[], productId: string, products: readonly Product[]): string[] {
  const byId = new Map(products.map((p) => [p.productId, p]));
  const product = byId.get(productId);
  if (!product || picks.includes(productId)) return [...picks];
  const kept = picks.filter((id) => byId.get(id)?.slot !== product.slot);
  return kept.length >= MAX_PICKS ? [...picks] : [...kept, productId];
}
