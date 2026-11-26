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
import { setupAfterOffers, type SetupWaiver } from "./offerRules";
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
  /** A price rule that waived this line's setup fee. oneTimeSetupInr is already without it. */
  offer?: SetupWaiver;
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
 * One-time setup fee for a bundle line. Shared by buildBundle and addonCandidates so the
 * add-on card shows exactly the setup fee a re-quote would add.
 */
export function setupFeeFor(product: Product, profile: BusinessProfile): number {
  return product.oneTimeSetupInr * (product.unit.includes("per site") ? profile.numSites : 1);
}

/** The setup fields of a bundle line, after any setup-fee offer rule. */
function setupLine(product: Product, profile: BusinessProfile): { oneTimeSetupInr: number; offer?: SetupWaiver } {
  const { setupInr, offer } = setupAfterOffers(product, setupFeeFor(product, profile));
  return { oneTimeSetupInr: setupInr, ...(offer ? { offer } : {}) };
}

/**
 * R_DEP auto-add: the cheapest eligible product from `product.requiresOneOf`, or null.
 * Shared by buildBundle and addonCandidates so the add-on card discloses exactly what
 * a re-quote would add.
 */
export function pickPrerequisite(
  product: Product,
  profile: BusinessProfile,
  catalogueMap: Map<string, Product>,
  priceMode: "mid" | "min" | "max" = "mid"
): { product: Product; price: number } | null {
  const eligiblePrereqs: { product: Product; price: number }[] = [];
  for (const reqId of product.requiresOneOf) {
    const reqProd = catalogueMap.get(reqId);
    if (!reqProd) continue;
    if (evaluate(reqProd, profile, { checkDependencies: false }).eligible) {
      eligiblePrereqs.push({ product: reqProd, price: getProductPrice(reqProd, priceMode) });
    }
  }
  if (eligiblePrereqs.length === 0) return null;
  // Pick cheapest prerequisite (stable sort keeps catalogue order on ties)
  eligiblePrereqs.sort((a, b) => a.price - b.price);
  return eligiblePrereqs[0];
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
      ...setupLine(product, profile),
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
      const pick = pickPrerequisite(product, profile, catalogueMap, priceMode);
      if (pick) {
        const best = pick.product;
        const bestPrice = pick.price;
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
          ...setupLine(best, profile),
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

// ── Add-ons (from catalogue slots, never a product list) ─────────────────────

/** Slots offered as one-tap add-ons on the quote screen. A slot list, not product IDs. */
export const ADDON_SLOTS = ["static_ip", "cctv", "failover", "mobile"] as const;

export interface AddonCandidate {
  productId: string;
  productName: string;
  slot: string;
  unit: string;
  /** Quantity a re-quote would use (same calculateQuantity as buildBundle). */
  quantity: number;
  /** Unit price at the bundle's price mode (same getProductPrice as buildBundle). */
  unitPriceInr: number;
  /** What R_DEP would auto-add because no prerequisite is in the bundle, if anything. */
  alsoAdds?: { productId: string; productName: string; monthlyInr: number };
  /** Everything one tap adds to the monthly total: this product plus any R_DEP line. */
  addedMonthlyInr: number;
  /** One-time setup fee one tap adds (this product plus any R_DEP line). */
  addedSetupInr: number;
  /** Contract term (months) before and after the tap; differs when the add-on has a longer minimum. */
  contractMonthsNow: number;
  contractMonthsAfter: number;
}

/**
 * Catalogue products whose slot is in `slots`, that pass eligibility for this profile
 * and are not already in the bundle. Each one discloses the product R_DEP would add
 * with it (computed with pickPrerequisite, the same logic buildBundle uses). Products
 * whose dependency cannot be met by any eligible product are left out.
 */
export function addonCandidates(
  profile: LeadProfileWithDevices,
  bundle: Pick<BundleResult, "items">,
  catalogue: Product[],
  slots: readonly string[] = ADDON_SLOTS,
  priceMode: "mid" | "min" | "max" = "mid"
): AddonCandidate[] {
  const catalogueMap = new Map<string, Product>(catalogue.map(p => [p.productId, p]));
  const inBundle = new Set(bundle.items.map(i => i.productId));
  const out: AddonCandidate[] = [];
  // Same term rule as buildBundle (max of minContractMonths) and quote() (12 when empty).
  const termOf = (months: number[]) => {
    const m = months.length > 0 ? Math.max(...months) : 0;
    return m > 0 ? m : 12;
  };
  const currentTerms = bundle.items.map(i => i.minContractMonths);

  for (const product of catalogue) {
    if (!slots.includes(product.slot) || inBundle.has(product.productId)) continue;
    if (!evaluate(product, profile, { checkDependencies: false }).eligible) continue;

    let alsoAdds: AddonCandidate["alsoAdds"];
    let prereq: Product | undefined;
    const deps = product.requiresOneOf ?? [];
    if (deps.length > 0 && !deps.some(id => inBundle.has(id))) {
      const pick = pickPrerequisite(product, profile, catalogueMap, priceMode);
      if (!pick) continue;
      prereq = pick.product;
      alsoAdds = {
        productId: pick.product.productId,
        productName: pick.product.productName,
        monthlyInr: pick.price * calculateQuantity(pick.product, profile),
      };
    }

    const quantity = calculateQuantity(product, profile);
    const unitPriceInr = getProductPrice(product, priceMode);
    out.push({
      productId: product.productId,
      productName: product.productName,
      slot: product.slot,
      unit: product.unit,
      quantity,
      unitPriceInr,
      ...(alsoAdds ? { alsoAdds } : {}),
      addedMonthlyInr: unitPriceInr * quantity + (alsoAdds?.monthlyInr ?? 0),
      addedSetupInr: setupLine(product, profile).oneTimeSetupInr + (prereq ? setupLine(prereq, profile).oneTimeSetupInr : 0),
      contractMonthsNow: termOf(currentTerms),
      contractMonthsAfter: termOf([
        ...currentTerms,
        product.minContractMonths,
        ...(prereq ? [prereq.minContractMonths] : []),
      ]),
    });
  }

  const slotOrder = (slot: string) => slots.indexOf(slot);
  return out.sort((a, b) => slotOrder(a.slot) - slotOrder(b.slot) || a.unitPriceInr - b.unitPriceInr);
}

/**
 * Rule IDs whose outcome differs between two bundles: R_DEP when a dependency
 * auto-add appears or disappears, and the failing rules of a product newly held in
 * `after`. A held product that is simply no longer requested is not a rule change
 * (a category-mode bundle lists every ineligible candidate; a re-quote only those asked
 * for). Sorted, unique. Empty when only the item list changed.
 */
export function changedRuleIds(
  before: Pick<BundleResult, "items" | "held" | "additionsForDependency">,
  after: Pick<BundleResult, "items" | "held" | "additionsForDependency">
): string[] {
  const changed = new Set<string>();
  const depKey = (d: DependencyAddition) => `${d.productId}<-${d.addedFor}`;
  const depsBefore = new Set(before.additionsForDependency.map(depKey));
  const depsAfter = new Set(after.additionsForDependency.map(depKey));
  for (const k of depsBefore) if (!depsAfter.has(k)) changed.add("R_DEP");
  for (const k of depsAfter) if (!depsBefore.has(k)) changed.add("R_DEP");

  const heldKey = (h: HeldProduct) => h.reasons.map(r => `${h.productId}:${r.ruleId}`);
  const heldBefore = new Set(before.held.flatMap(heldKey));
  const heldAfter = new Set(after.held.flatMap(heldKey));
  for (const k of heldAfter) if (!heldBefore.has(k)) changed.add(k.split(":")[1]);

  return Array.from(changed).sort();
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
