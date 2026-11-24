/**
 * src/domain/bundle.ts
 * Pure TypeScript bundle construction, dependency auto-resolution, and named recipes.
 * Zero I/O, zero external framework dependencies.
 */

import type { Product } from "./catalogue";
import { getProductMidPrice } from "./catalogue";
import type { BusinessProfile, EligibilityReason } from "./eligibility";
import { evaluate } from "./eligibility";
import type { RankedAlternative } from "./ranking";
import { rankAlternatives, segmentFitOf } from "./ranking";

export interface BundleItem {
  productId: string;
  productName: string;
  category: string;
  unit: string;
  quantity: number;
  unitPriceInr: number;
  totalMonthlyInr: number;
  oneTimeSetupInr: number;
  minContractMonths: number;
  typicalInstallDays: number;
  reason: string;
  isDependencyAddition?: boolean;
}

export interface HeldProduct {
  productId: string;
  productName: string;
  reasons: EligibilityReason[];
}

export interface DependencyAddition {
  productId: string;
  productName: string;
  addedFor: string;
  reason: string;
}

export interface NotSelectedProduct {
  productId: string;
  productName: string;
  reason: string;
}

export interface BundleResult {
  items: BundleItem[];
  held: HeldProduct[];
  additionsForDependency: DependencyAddition[];
  monthlyTotalInr: number;
  oneTimeSetupInr: number;
  maxContractMonths: number;
  maxTypicalInstallDays: number;
  /** Category mode only: TOPSIS ranking of eligible alternatives, keyed by slot. */
  ranking?: Record<string, RankedAlternative[]>;
  /** Category mode only: eligible products left out because they don't fit the segment. */
  notSelected?: NotSelectedProduct[];
}

export interface DeviceCounts {
  lines?: number;
  users?: number;
  ips?: number;
  channels?: number;
  counters?: number;
  devices?: number;
  cameras?: number;
  vehicles?: number;
}

export interface LeadProfileWithDevices extends BusinessProfile {
  deviceCounts?: DeviceCounts;
}

export interface LeadNeeds {
  categories?: string[];
  productIds?: string[];
  recipeName?: string;
  maxBudgetInr?: number;
}

export interface BundleOptions {
  catalogue: Product[];
  priceMode?: "mid" | "min" | "max";
  quantities?: Record<string, number>;
  /** Demand counts per productId for the profile's segment (category mode ranking input). */
  popularity?: Record<string, number>;
}

/**
 * Calculates quantity for a product given business profile dimensions.
 * Enforces sensible business caps.
 */
export function calculateQuantity(
  product: Product,
  profile: LeadProfileWithDevices,
  overrides?: Record<string, number>
): number {
  if (overrides && overrides[product.productId] !== undefined) {
    return Math.max(1, overrides[product.productId]);
  }

  const unit = product.unit.toLowerCase().trim();
  const d = profile.deviceCounts;

  if (unit.includes("per site")) {
    return Math.max(1, Math.min(50, profile.numSites));
  }
  if (unit.includes("per line")) {
    return d?.lines ?? Math.max(1, Math.min(50, profile.employeeCount));
  }
  if (unit.includes("per user")) {
    return d?.users ?? Math.max(1, Math.min(100, profile.employeeCount));
  }
  if (unit.includes("per ip")) {
    return d?.ips ?? 1;
  }
  if (unit.includes("per channel")) {
    return d?.channels ?? Math.max(1, Math.min(10, Math.ceil(profile.employeeCount / 2)));
  }
  if (unit.includes("per counter")) {
    return d?.counters ?? Math.max(1, Math.min(10, profile.numSites));
  }
  if (unit.includes("per device")) {
    return d?.devices ?? Math.max(1, Math.min(50, profile.employeeCount));
  }
  if (unit.includes("per camera")) {
    return d?.cameras ?? Math.max(1, Math.min(20, profile.numSites * 2));
  }
  if (unit.includes("per vehicle")) {
    return d?.vehicles ?? Math.max(1, Math.min(20, 2));
  }

  // per account, per number, per pack, default
  return 1;
}

/**
 * Selects unit price based on price mode (default "mid").
 */
export function getProductPrice(product: Product, mode: "mid" | "min" | "max" = "mid"): number {
  if (mode === "min") return product.priceMinInrPerMonth;
  if (mode === "max") return product.priceMaxInrPerMonth;
  return getProductMidPrice(product);
}

/**
 * Builds an optimal, dependency-resolved telecom bundle for a business.
 */
export function buildBundle(
  profile: LeadProfileWithDevices,
  needs: LeadNeeds,
  options: BundleOptions
): BundleResult {
  const { catalogue, priceMode = "mid", quantities, popularity = {} } = options;
  const catalogueMap = new Map<string, Product>(catalogue.map(p => [p.productId, p]));

  // 1. Determine candidate product IDs
  let candidateIds: string[] = [];
  let categoryMode = false;

  if (needs.recipeName && RECIPES_MAP[needs.recipeName]) {
    candidateIds = [...RECIPES_MAP[needs.recipeName].productIds];
  } else if (needs.productIds && needs.productIds.length > 0) {
    candidateIds = [...needs.productIds];
  } else {
    categoryMode = true;
    // Select products based on stated categories or all catalogue products
    candidateIds = catalogue
      .filter(p => !needs.categories || needs.categories.length === 0 || needs.categories.includes(p.category))
      .map(p => p.productId);
  }

  const selectedItems: BundleItem[] = [];
  const held: HeldProduct[] = [];
  const additionsForDependency: DependencyAddition[] = [];

  // 2. Initial evaluation without bundle context (eligibility rules are unchanged)
  const eligibleProducts: Product[] = [];
  for (const pid of candidateIds) {
    const product = catalogueMap.get(pid);
    if (!product) continue;

    const evalResult = evaluate(product, profile, { checkDependencies: false });
    if (evalResult.eligible) {
      eligibleProducts.push(product);
    } else {
      held.push({
        productId: product.productId,
        productName: product.productName,
        reasons: evalResult.reasons.filter(r => !r.passed),
      });
    }
  }

  const makeItem = (product: Product, reason: string): BundleItem => {
    const qty = calculateQuantity(product, profile, quantities);
    const unitPrice = getProductPrice(product, priceMode);
    return {
      productId: product.productId,
      productName: product.productName,
      category: product.category,
      unit: product.unit,
      quantity: qty,
      unitPriceInr: unitPrice,
      totalMonthlyInr: unitPrice * qty,
      oneTimeSetupInr: product.oneTimeSetupInr * (product.unit.includes("per site") ? profile.numSites : 1),
      minContractMonths: product.minContractMonths,
      typicalInstallDays: product.typicalInstallDays,
      reason,
    };
  };

  const defaultReason = `Matched for ${profile.segment ?? "small business"} profile in Tier ${profile.cityTier}`;
  let ranking: Record<string, RankedAlternative[]> | undefined;
  let notSelected: NotSelectedProduct[] | undefined;

  if (!categoryMode) {
    for (const product of eligibleProducts) selectedItems.push(makeItem(product, defaultReason));
  } else {
    ranking = {};
    notSelected = [];
    const bySlot = new Map<string, Product[]>();
    for (const product of eligibleProducts) {
      const group = bySlot.get(product.slot) ?? [];
      group.push(product);
      bySlot.set(product.slot, group);
    }

    for (const [slot, group] of bySlot) {
      if (group.length === 1) {
        const product = group[0];
        if (profile.segment === undefined || product.targetSegments.includes(profile.segment)) {
          selectedItems.push(makeItem(product, defaultReason));
        } else {
          notSelected.push({
            productId: product.productId,
            productName: product.productName,
            reason: `Aimed at ${product.targetSegments.join(", ")} businesses, not ${profile.segment}. You can still add it.`,
          });
        }
        continue;
      }

      const inputs = group.map(product => ({
        productId: product.productId,
        productName: product.productName,
        price: getProductPrice(product, priceMode) * calculateQuantity(product, profile, quantities),
        segmentFit: segmentFitOf(product, profile.segment),
        installSpeed: product.typicalInstallDays,
        popularity: popularity[product.productId] ?? 0,
      }));
      const ranked = rankAlternatives(inputs);
      ranking[slot] = ranked;

      const winner = ranked[0];
      const product = catalogueMap.get(winner.productId)!;
      selectedItems.push(makeItem(product, describeWinner(slot, ranked, profile.segment)));
    }
  }

  // 3. Resolve dependencies (requires_one_of)
  const currentBundleIds = new Set(selectedItems.map(i => i.productId));
  const itemsToAdd: BundleItem[] = [];

  for (const item of selectedItems) {
    const product = catalogueMap.get(item.productId);
    if (!product || !product.requiresOneOf || product.requiresOneOf.length === 0) continue;

    const satisfiesPrereq = product.requiresOneOf.some(id => currentBundleIds.has(id));
    if (!satisfiesPrereq) {
      // Find eligible connectivity candidates from requires_one_of
      const eligiblePrereqs: { product: Product; price: number }[] = [];
      for (const reqId of product.requiresOneOf) {
        const reqProd = catalogueMap.get(reqId);
        if (!reqProd) continue;

        const evalReq = evaluate(reqProd, profile, { checkDependencies: false });
        if (evalReq.eligible) {
          eligiblePrereqs.push({
            product: reqProd,
            price: getProductPrice(reqProd, priceMode),
          });
        }
      }

      if (eligiblePrereqs.length > 0) {
        // Pick cheapest prerequisite
        eligiblePrereqs.sort((a, b) => a.price - b.price);
        const best = eligiblePrereqs[0].product;
        const bestPrice = eligiblePrereqs[0].price;
        const qty = calculateQuantity(best, profile, quantities);

        currentBundleIds.add(best.productId);

        const depItem: BundleItem = {
          productId: best.productId,
          productName: best.productName,
          category: best.category,
          unit: best.unit,
          quantity: qty,
          unitPriceInr: bestPrice,
          totalMonthlyInr: bestPrice * qty,
          oneTimeSetupInr: best.oneTimeSetupInr * (best.unit.includes("per site") ? profile.numSites : 1),
          minContractMonths: best.minContractMonths,
          typicalInstallDays: best.typicalInstallDays,
          reason: `Added automatically as prerequisite connectivity base for ${product.productName}`,
          isDependencyAddition: true,
        };

        itemsToAdd.push(depItem);
        additionsForDependency.push({
          productId: best.productId,
          productName: best.productName,
          addedFor: product.productId,
          reason: `Prerequisite base connectivity for ${product.productName}`,
        });
      }
    }
  }

  // Merge auto-added items
  for (const add of itemsToAdd) {
    if (!selectedItems.some(i => i.productId === add.productId)) {
      selectedItems.push(add);
    }
  }

  // 4. Calculate aggregates
  const monthlyTotalInr = selectedItems.reduce((sum, item) => sum + item.totalMonthlyInr, 0);
  const oneTimeSetupInr = selectedItems.reduce((sum, item) => sum + item.oneTimeSetupInr, 0);
  const maxContractMonths = selectedItems.length > 0
    ? Math.max(...selectedItems.map(i => i.minContractMonths))
    : 0;
  const maxTypicalInstallDays = selectedItems.length > 0
    ? Math.max(...selectedItems.map(i => i.typicalInstallDays))
    : 0;

  return {
    items: selectedItems,
    held,
    additionsForDependency,
    monthlyTotalInr,
    oneTimeSetupInr,
    maxContractMonths,
    maxTypicalInstallDays,
    ...(ranking ? { ranking } : {}),
    ...(notSelected ? { notSelected } : {}),
  };
}

/**
 * Deterministic one-line reason for a slot winner, built only from the TOPSIS breakdown.
 */
function describeWinner(slot: string, ranked: RankedAlternative[], segment: string | undefined): string {
  const winner = ranked[0];
  const col = (c: "price" | "segmentFit" | "installSpeed") => ranked.map(r => r.breakdown[c].raw);
  const b = winner.breakdown;
  const parts: string[] = [];
  const prices = col("price");
  if (b.price.raw === Math.min(...prices) && Math.max(...prices) > Math.min(...prices)) {
    parts.push(segment ? "lowest price among segment matches" : "lowest price");
  }
  const fits = col("segmentFit");
  if (b.segmentFit.raw === 1 && Math.min(...fits) === 0) parts.push("targets your segment");
  const days = col("installSpeed");
  if (b.installSpeed.raw === Math.min(...days) && Math.max(...days) > Math.min(...days)) parts.push("fastest install");
  if (parts.length === 0) parts.push("best overall balance of price, fit and install time");
  const label = slot.replace(/_/g, " ");
  return `Best of ${ranked.length} ${label} options for ${segment ?? "small business"}: ${parts.join(", ")}, ${b.installSpeed.raw}-day install`;
}

// ── Named Recipes Configuration Data ──────────────────────────────────────────

export interface RecipeConfig {
  id: string;
  name: string;
  tagline: string;
  description: string;
  targetSegment: string;
  recommendedProfile: LeadProfileWithDevices;
  productIds: string[];
}

export const NAMED_RECIPES: RecipeConfig[] = [
  {
    id: "dukaan_digital",
    name: "Dukaan Digital",
    tagline: "High-speed broadband, billing & guest Wi-Fi for retail counters",
    description: "Designed for small shops, salons, bakeries and retail counters (1 site, 2-3 staff). No GSTIN required.",
    targetSegment: "micro",
    recommendedProfile: {
      segment: "micro",
      cityTier: 2,
      numSites: 1,
      employeeCount: 3,
      hasGstin: false,
      gstinStatus: null,
      deviceCounts: { lines: 2, counters: 1 },
    },
    productIds: ["P01", "P07", "P19", "P22"], // Fibre 100, Postpaid 299, Cloud POS, Secure Wi-Fi
  },
  {
    id: "clinic_office_pro",
    name: "Clinic and Office Pro",
    tagline: "300 Mbps fibre, official email, device antivirus & cloud backup",
    description: "Designed for clinics, law chambers, CA firms and diagnostic labs (~6 staff).",
    targetSegment: "prof",
    recommendedProfile: {
      segment: "prof",
      cityTier: 1,
      numSites: 1,
      employeeCount: 6,
      hasGstin: true,
      gstinStatus: "Active",
      deviceCounts: { lines: 3, users: 6, devices: 6 },
    },
    productIds: ["P02", "P07", "P16", "P20", "P17"], // Fibre 300, Postpaid 299, Email Suite, Endpoint Security, Backup 1TB
  },
  {
    id: "one_bill_multisite",
    name: "One Bill Multi-site",
    tagline: "Branch broadband with automatic 4G failover, CCTV & toll-free lines",
    description: "Designed for multi-outlet retail, distribution hubs and branches (3 sites).",
    targetSegment: "multi",
    recommendedProfile: {
      segment: "multi",
      cityTier: 1,
      numSites: 3,
      employeeCount: 15,
      hasGstin: true,
      gstinStatus: "Active",
      deviceCounts: { lines: 6, cameras: 6 },
    },
    productIds: ["P02", "P09", "P07", "P23", "P13"], // Fibre 300, Failover, Postpaid 299, Cloud CCTV, Toll-free
  },
  {
    id: "factory_core",
    name: "Factory Core",
    tagline: "Dedicated leased internet, perimeter firewall, mobile fleet & IoT sensors",
    description: "Designed for workshops, auto ancillary, packaging and manufacturing units (~25 staff).",
    targetSegment: "mfg",
    recommendedProfile: {
      segment: "mfg",
      cityTier: 1,
      numSites: 1,
      employeeCount: 25,
      hasGstin: true,
      gstinStatus: "Active",
      deviceCounts: { lines: 8, users: 15, devices: 5 },
    },
    productIds: ["P05", "P21", "P08", "P16", "P24"], // Leased Line 20, Firewall, Postpaid 599, Email, Machine Monitoring IoT
  },
];

export const RECIPES_MAP: Record<string, RecipeConfig> = Object.fromEntries(
  NAMED_RECIPES.map(r => [r.name, r])
);
