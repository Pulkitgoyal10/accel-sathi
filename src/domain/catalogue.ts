/**
 * src/domain/catalogue.ts
 * Pure TypeScript product catalogue types and parsing.
 * Zero I/O, zero external framework dependencies.
 */

export interface Product {
  productId: string;
  category: string;
  productName: string;
  description: string;
  unit: string;
  priceMinInrPerMonth: number;
  priceMaxInrPerMonth: number;
  oneTimeSetupInr: number;
  minContractMonths: number;
  availableCityTiers: number[];
  minEmployees: number;
  minSites: number;
  requiresGstin: boolean;
  requiresOneOf: string[];
  typicalInstallDays: number;
  targetSegments: string[];
  /** Products in the same slot are substitutes; a category-mode bundle takes one per slot. */
  slot: string;
}

export function parseCatalogue(data: unknown): Product[] {
  if (!Array.isArray(data)) {
    throw new Error("Invalid catalogue data: expected an array");
  }

  return data.map((item, idx) => {
    if (!item || typeof item !== "object") {
      throw new Error(`Invalid catalogue item at index ${idx}`);
    }
    const p = item as Record<string, unknown>;

    return {
      productId: String(p.productId ?? p.product_id ?? ""),
      category: String(p.category ?? ""),
      productName: String(p.productName ?? p.product_name ?? ""),
      description: String(p.description ?? ""),
      unit: String(p.unit ?? ""),
      priceMinInrPerMonth: Number(p.priceMinInrPerMonth ?? p.price_min_inr_per_month ?? 0),
      priceMaxInrPerMonth: Number(p.priceMaxInrPerMonth ?? p.price_max_inr_per_month ?? 0),
      oneTimeSetupInr: Number(p.oneTimeSetupInr ?? p.one_time_setup_inr ?? 0),
      minContractMonths: Number(p.minContractMonths ?? p.min_contract_months ?? 0),
      availableCityTiers: Array.isArray(p.availableCityTiers)
        ? p.availableCityTiers.map(Number)
        : String(p.available_city_tiers ?? "1;2").split(";").map(Number),
      minEmployees: Number(p.minEmployees ?? p.min_employees ?? 1),
      minSites: Number(p.minSites ?? p.min_sites ?? 1),
      requiresGstin: typeof p.requiresGstin === "boolean"
        ? p.requiresGstin
        : String(p.requires_gstin ?? "").toUpperCase() === "Y",
      requiresOneOf: Array.isArray(p.requiresOneOf)
        ? (p.requiresOneOf as string[])
        : p.requires_one_of
        ? String(p.requires_one_of).split("|").map(s => s.trim()).filter(Boolean)
        : [],
      typicalInstallDays: Number(p.typicalInstallDays ?? p.typical_install_days ?? 3),
      targetSegments: Array.isArray(p.targetSegments)
        ? (p.targetSegments as string[])
        : p.target_segments
        ? String(p.target_segments).split(";").map(s => s.trim()).filter(Boolean)
        : [],
      // Default to the productId so an unknown product stays standalone.
      slot: typeof p.slot === "string" && p.slot.trim() !== ""
        ? p.slot.trim()
        : String(p.productId ?? p.product_id ?? ""),
    };
  });
}

/**
 * Returns the midpoint monthly price for a product.
 * Mid price = (priceMin + priceMax) / 2
 */
export function getProductMidPrice(product: Product): number {
  return Math.round((product.priceMinInrPerMonth + product.priceMaxInrPerMonth) / 2);
}
