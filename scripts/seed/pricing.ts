/** Seeded quotes and orders are priced ONLY by buildBundle + quote(). Nothing here sets a price. */
import type { Faker } from "@faker-js/faker";
import { buildBundle, NAMED_RECIPES, type BundleResult } from "../../src/domain/bundle";
import { parseCatalogue, type Product } from "../../src/domain/catalogue";
import type { BusinessProfile } from "../../src/domain/eligibility";
import { quote, type QuoteResult } from "../../src/domain/quote";
import catalogueJson from "../../src/server/data/catalogue.json";
import type { SeedProfile } from "./profiles";

export const catalogue: Product[] = parseCatalogue(catalogueJson);

export function toBusinessProfile(p: SeedProfile): BusinessProfile {
  return {
    city: p.city,
    cityTier: p.cityTier,
    employeeCount: p.employees,
    numSites: p.sites,
    hasGstin: p.hasGstin,
    gstinStatus: p.gstinStatus,
    segment: p.segment,
  };
}

export interface Priced {
  bundle: BundleResult;
  q: QuoteResult;
  /** Product ids and quantities exactly as the bundle built them. */
  items: { productId: string; qty: number; unitPaise: number }[];
  /** First-order charge in paise: monthly total + one-time setup. */
  totalPaise: number;
  monthlyPaise: number;
}

const CATEGORIES = [...new Set(catalogue.map((c) => c.category))].sort();

/** Half the time a 2-3 product pick from the segment's named recipe, otherwise one category. Null if nothing is eligible. */
export function priceFor(p: SeedProfile, f: Faker): Priced | null {
  const recipe = NAMED_RECIPES.find((r) => r.targetSegment === p.segment)!;
  const useRecipe = f.number.float() < 0.5;
  const needs = useRecipe
    ? { productIds: f.helpers.arrayElements(recipe.productIds, { min: 2, max: 3 }) }
    : { categories: [f.helpers.arrayElement(CATEGORIES)] };
  const bundle = buildBundle(toBusinessProfile(p), needs, { catalogue, priceMode: "mid" });
  if (bundle.items.length === 0) return null;
  const q = quote(bundle);
  return {
    bundle,
    q,
    items: bundle.items.map((i) => ({ productId: i.productId, qty: i.quantity, unitPaise: Math.round(i.unitPriceInr * 100) })),
    totalPaise: Math.round((q.monthlyTotalInr + q.oneTimeSetupInr) * 100),
    monthlyPaise: Math.round(q.monthlyTotalInr * 100),
  };
}

/** Retry until a non-empty bundle comes out (a few segments/GSTIN states hold most products). */
export function priceForOrThrow(p: SeedProfile, f: Faker): Priced {
  for (let i = 0; i < 25; i++) {
    const r = priceFor(p, f);
    if (r) return r;
  }
  throw new Error(`No eligible bundle for ${p.id}`);
}
