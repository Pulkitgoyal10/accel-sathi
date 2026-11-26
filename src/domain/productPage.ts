/**
 * src/domain/productPage.ts
 * Decisions for the product detail page: "Works for you?", "Frequently bought together" and the
 * install estimate. All of it comes from the rule registry, bundle logic and tracker; nothing is
 * a product-ID list. Pure TypeScript. Zero I/O.
 */

import { ADDON_SLOTS, addonCandidates, pickPrerequisite, type BundleResult } from "./bundle";
import { getProductMidPrice, type Product } from "./catalogue";
import { evaluate, type BusinessProfile, type EligibilityReason, type RuleId } from "./eligibility";
import { getRule } from "./rules";
import { computeTrackerTimeline } from "./tracker";

/**
 * The smallest business without a GSTIN. A companion offered to a guest must pass the rules for
 * it, so nothing is suggested that depends on facts the guest has not given.
 */
export const GUEST_FLOOR_PROFILE: BusinessProfile = {
  cityTier: 2,
  employeeCount: 1,
  numSites: 1,
  hasGstin: false,
  gstinStatus: null,
};

export type VerdictStatus = "works" | "depends" | "blocked";

export interface UncheckedRule {
  ruleId: "R_EMP" | "R_SITES" | "R_TIER";
  /** The catalogue minimum (staff, sites) or the only city tier served. */
  value: number;
}

export interface ProductVerdict {
  status: VerdictStatus;
  basis: "saved" | "guest";
  /** The rules that were run. Failed ones first. */
  reasons: EligibilityReason[];
  /** Conditions we could not check because a guest has not told us (guest only). */
  unchecked: UncheckedRule[];
  /** R_DEP: the product also needs one of these base connections. */
  requiresOneOf: string[];
}

const failedFirst = (a: EligibilityReason, b: EligibilityReason) => Number(a.passed) - Number(b.passed);

/**
 * With a saved profile every eligibility rule runs. For a guest only R_GSTIN can run (assuming no
 * GSTIN); the other catalogue minimums are listed as unchecked, never guessed.
 */
export function productVerdict(product: Product, savedProfile?: BusinessProfile): ProductVerdict {
  const requiresOneOf = [...product.requiresOneOf];
  if (savedProfile) {
    // A base connection is added to the bundle later, so R_DEP is shown separately.
    const result = evaluate(product, savedProfile, { checkDependencies: false });
    return {
      status: result.eligible ? "works" : "blocked",
      basis: "saved",
      reasons: result.reasons.filter((r) => r.ruleId !== "R_DEP").sort(failedFirst),
      unchecked: [],
      requiresOneOf,
    };
  }

  const gstin = evaluate(product, GUEST_FLOOR_PROFILE, { checkDependencies: false }).reasons.filter(
    (r) => r.ruleId === "R_GSTIN"
  );
  if (gstin.length !== 1 || !getRule("R_GSTIN")) throw new Error("R_GSTIN did not run");

  const unchecked: UncheckedRule[] = [];
  if (product.minEmployees > 1) unchecked.push({ ruleId: "R_EMP", value: product.minEmployees });
  if (product.minSites > 1) unchecked.push({ ruleId: "R_SITES", value: product.minSites });
  if (product.availableCityTiers.length === 1) unchecked.push({ ruleId: "R_TIER", value: product.availableCityTiers[0] });

  return {
    status: !gstin[0].passed ? "blocked" : unchecked.length > 0 ? "depends" : "works",
    basis: "guest",
    reasons: gstin,
    unchecked,
    requiresOneOf,
  };
}

export const failedRuleIds = (v: ProductVerdict): RuleId[] => v.reasons.filter((r) => !r.passed).map((r) => r.ruleId);

export interface CompanionProduct {
  productId: string;
  productName: string;
  unit: string;
  /** Catalogue mid price for one unit, per month. */
  unitPriceInr: number;
  /** "base": the connection this product needs. "addon": from an add-on slot. */
  relation: "base" | "addon";
  /** R_DEP: adding this also adds a base connection that is not already covered. */
  alsoAdds?: { productId: string; productName: string; unit: string; unitPriceInr: number };
}

export const MAX_COMPANIONS = 3;

/**
 * Companions for one product: the base connection it needs (the same one a quote would add), then
 * add-on slot products, most ordered first. Every companion and every product it drags in passes
 * the eligibility rules for the profile (or for GUEST_FLOOR_PROFILE).
 */
export function boughtTogether(
  product: Product,
  catalogue: Product[],
  savedProfile?: BusinessProfile,
  popularity: Record<string, number> = {}
): CompanionProduct[] {
  const profile = savedProfile ?? GUEST_FLOOR_PROFILE;
  const byId = new Map(catalogue.map((p) => [p.productId, p]));
  const asCompanion = (p: Product) => ({
    productId: p.productId,
    productName: p.productName,
    unit: p.unit,
    unitPriceInr: getProductMidPrice(p),
  });

  // A product the business cannot order does not satisfy anyone's dependency.
  const orderable = evaluate(product, profile, { checkDependencies: false }).eligible;
  const base =
    orderable && product.requiresOneOf.length > 0 ? pickPrerequisite(product, profile, byId)?.product : undefined;

  const inBundle = [...(orderable ? [product.productId] : []), ...(base ? [base.productId] : [])];
  const addons = addonCandidates(profile, { items: inBundle.map((productId) => ({ productId }) as BundleResult["items"][number]) }, catalogue, ADDON_SLOTS)
    // never the product itself or a substitute for it, nor an add-on that would drag in a
    // substitute (for it, or for the base already suggested): that would be a second line
    .filter((a) => {
      if (a.productId === product.productId || a.slot === product.slot) return false;
      const extra = a.alsoAdds ? byId.get(a.alsoAdds.productId)! : undefined;
      return !extra || (extra.slot !== product.slot && extra.slot !== base?.slot);
    })
    .sort((a, b) => (popularity[b.productId] ?? 0) - (popularity[a.productId] ?? 0));

  // One per slot, so two substitutes are never suggested side by side.
  const seenSlots = new Set<string>(base ? [base.slot] : []);
  const out: CompanionProduct[] = base ? [{ ...asCompanion(base), relation: "base" }] : [];
  for (const a of addons) {
    if (out.length >= MAX_COMPANIONS) break;
    if (seenSlots.has(a.slot) || out.some((c) => c.productId === a.productId)) continue;
    seenSlots.add(a.slot);
    out.push({
      ...asCompanion(byId.get(a.productId)!),
      relation: "addon",
      ...(a.alsoAdds ? { alsoAdds: asCompanion(byId.get(a.alsoAdds.productId)!) } : {}),
    });
  }
  return out;
}

/** The tracker's own day range for an order of just this product. An estimate. */
export function installEstimate(product: Product): { min: number; max: number } {
  const timeline = computeTrackerTimeline({
    items: [],
    held: [],
    additionsForDependency: [],
    monthlyTotalInr: 0,
    oneTimeSetupInr: 0,
    maxContractMonths: product.minContractMonths,
    maxTypicalInstallDays: product.typicalInstallDays,
  });
  return { min: timeline.installRangeMinDays, max: timeline.installRangeMaxDays };
}
