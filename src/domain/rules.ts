/**
 * src/domain/rules.ts
 * The rule registry: every decision rule the system applies, with an ID, a version,
 * a plain-language description and (for eligibility) the function that runs it.
 * Pure TypeScript. Zero I/O. Never hard-codes product IDs.
 *
 * "basis" text is illustrative of general norms (plan/1_PROBLEM_AND_SOLUTION.md §6).
 * It is not a legal opinion and does not cite an exact provision.
 */

import type { Product } from "./catalogue";
import { OFFER_RULE_VERSION } from "./offerRules";
import type { BusinessProfile, EvaluationContext } from "./eligibility";

export const RULE_VERSION = "1.0.0";

export type RuleKind = "eligibility" | "kyc" | "offer";

/** What one eligibility rule says about one product. ruleId/version/decision are added by evaluate(). */
export interface RuleVerdict {
  code: string;
  message: string;
  passed: boolean;
}

export type EligibilityRuleFn = (
  product: Product,
  profile: BusinessProfile,
  context?: EvaluationContext
) => RuleVerdict | null;

export interface RuleEntry {
  id: string;
  version: string;
  title: string;
  /** One-line description of what the rule checks. */
  checks: string;
  /** Illustrative basis; marked as such wherever it is shown. */
  basis: string;
  kind: RuleKind;
  /** Present only on eligibility rules; KYC rules run inside evaluateKyc(). */
  run?: EligibilityRuleFn;
}

export type Decision = "eligible" | "excluded" | "needs_review";

export function decisionFromPassed(passed: boolean): Decision {
  return passed ? "eligible" : "excluded";
}

/** Maps a KYC status pill to a decision. Name/ID mismatches and low OCR confidence go to a person. */
export function kycDecision(pill: string): Decision {
  if (pill === "Valid") return "eligible";
  if (pill === "Human review" || pill === "Needs confirmation") return "needs_review";
  return "excluded";
}

// ── Eligibility rule functions ──────────────────────────────────────────────

const ruleTier: EligibilityRuleFn = (product, profile) => {
  if (!product.availableCityTiers.includes(profile.cityTier)) {
    return {
      code: "TIER_NOT_SUPPORTED",
      message: `Product is not available in Tier ${profile.cityTier} cities (available in Tier ${product.availableCityTiers.join(", ")})`,
      passed: false,
    };
  }
  return { code: "TIER_ELIGIBLE", message: `Product available in Tier ${profile.cityTier}`, passed: true };
};

const ruleEmployees: EligibilityRuleFn = (product, profile) => {
  if (profile.employeeCount < product.minEmployees) {
    return {
      code: "MIN_EMPLOYEES_NOT_MET",
      message: `Requires at least ${product.minEmployees} employees (business has ${profile.employeeCount})`,
      passed: false,
    };
  }
  return {
    code: "EMPLOYEE_COUNT_ELIGIBLE",
    message: `Employee count (${profile.employeeCount}) meets minimum of ${product.minEmployees}`,
    passed: true,
  };
};

const ruleSites: EligibilityRuleFn = (product, profile) => {
  if (profile.numSites < product.minSites) {
    return {
      code: "MIN_SITES_NOT_MET",
      message: `Requires at least ${product.minSites} sites (business has ${profile.numSites})`,
      passed: false,
    };
  }
  return {
    code: "SITES_COUNT_ELIGIBLE",
    message: `Site count (${profile.numSites}) meets minimum of ${product.minSites}`,
    passed: true,
  };
};

const ruleGstin: EligibilityRuleFn = (product, profile) => {
  if (!product.requiresGstin) {
    return { code: "GSTIN_OPTIONAL", message: "GSTIN is optional for this product", passed: true };
  }
  if (profile.hasGstin && profile.gstinStatus === "Active") {
    return { code: "GSTIN_ACTIVE", message: "Active GSTIN verified", passed: true };
  }
  if (!profile.hasGstin || profile.gstinStatus === "NotFound" || !profile.gstinStatus) {
    return {
      code: "GSTIN_REQUIRED",
      message: "Product requires a verified active GSTIN registration",
      passed: false,
    };
  }
  if (profile.gstinStatus === "Cancelled") {
    return {
      code: "GSTIN_CANCELLED",
      message: "GSTIN registration is cancelled; cannot activate GSTIN-mandated services",
      passed: false,
    };
  }
  if (profile.gstinStatus === "Suspended") {
    return {
      code: "GSTIN_SUSPENDED",
      message: "GSTIN registration is suspended; pending tax authority review",
      passed: false,
    };
  }
  return {
    code: "GSTIN_INACTIVE",
    message: `GSTIN status is ${profile.gstinStatus}; active registration required`,
    passed: false,
  };
};

const ruleDependency: EligibilityRuleFn = (product, _profile, context) => {
  if (!product.requiresOneOf || product.requiresOneOf.length === 0) return null;
  const shouldCheckDeps = context?.checkDependencies ?? context?.bundleProductIds !== undefined;
  if (!shouldCheckDeps) {
    // Standalone evaluation: dependencies are resolved later, during bundle building.
    return {
      code: "DEPENDENCY_DEFERRED",
      message: `Requires base connectivity: ${product.requiresOneOf.join(", ")}`,
      passed: true,
    };
  }
  const bundleIds = context?.bundleProductIds ?? [];
  if (!product.requiresOneOf.some((reqId) => bundleIds.includes(reqId))) {
    return {
      code: "DEPENDENCY_MISSING",
      message: `Requires at least one base connectivity product: ${product.requiresOneOf.join(", ")}`,
      passed: false,
    };
  }
  return {
    code: "DEPENDENCY_SATISFIED",
    message: "Prerequisite base connectivity product included",
    passed: true,
  };
};

const ruleTerm: EligibilityRuleFn = (product) => ({
  code: "CONTRACT_TERM",
  message: `Minimum contract term is ${product.minContractMonths} months`,
  passed: true,
});

const COMMERCIAL = "Commercial availability rule from the product catalogue; no legal basis claimed.";
const KYC_NOTE = "Illustrative of DoT/TRAI subscriber-verification norms (proof of identity and address); not a legal opinion.";

/** Order matters: evaluate() emits reasons in this order. */
export const RULE_REGISTRY: readonly RuleEntry[] = [
  { id: "R_TIER", version: RULE_VERSION, kind: "eligibility", title: "City tier availability",
    checks: "The product is sold in the business's city tier.", basis: COMMERCIAL, run: ruleTier },
  { id: "R_EMP", version: RULE_VERSION, kind: "eligibility", title: "Minimum employees",
    checks: "Employee count meets the product's minimum.", basis: COMMERCIAL, run: ruleEmployees },
  { id: "R_SITES", version: RULE_VERSION, kind: "eligibility", title: "Minimum sites",
    checks: "Site count meets the product's minimum.", basis: COMMERCIAL, run: ruleSites },
  { id: "R_GSTIN", version: RULE_VERSION, kind: "eligibility", title: "GSTIN where required",
    checks: "Products that need a GSTIN require an active one; all others never ask.",
    basis: "A cancelled GSTIN cannot support GST-linked invoicing; an unregistered small business is not acting illegally by buying a connection (illustrative).",
    run: ruleGstin },
  { id: "R_DEP", version: RULE_VERSION, kind: "eligibility", title: "Base connectivity dependency",
    checks: "Add-ons need at least one listed base product in the same bundle.", basis: COMMERCIAL, run: ruleDependency },
  { id: "R_TERM", version: RULE_VERSION, kind: "eligibility", title: "Minimum contract term",
    checks: "States the minimum contract length; informational, never excludes.", basis: COMMERCIAL, run: ruleTerm },

  { id: "R_OFFER_WIFI", version: OFFER_RULE_VERSION, kind: "offer", title: "Demo offer: Secure Wi-Fi setup fee waived",
    checks: "A managed Wi-Fi line in the bundle has its own one-time setup fee waived. No other price changes.", basis: "Demo offer made up for this prototype." },
  { id: "KYC_DOC_PRESENT", version: RULE_VERSION, kind: "kyc", title: "Document present and legible",
    checks: "Each required document is uploaded and readable (OCR confidence at least 0.6).", basis: KYC_NOTE },
  { id: "KYC_GSTIN_REGISTRY", version: RULE_VERSION, kind: "kyc", title: "GSTIN format and registry status",
    checks: "GSTIN checksum is valid and the simulated registry shows it Active.",
    basis: "A cancelled GSTIN is a billing-legality check, not an identity check (illustrative)." },
  { id: "KYC_UDYAM_FORMAT_REGISTRY", version: RULE_VERSION, kind: "kyc", title: "Udyam format and registry",
    checks: "Udyam number matches the format and is found in the simulated MSME registry.", basis: KYC_NOTE },
  { id: "KYC_NAME_MATCH", version: RULE_VERSION, kind: "kyc", title: "Name agreement across documents",
    checks: "Trade, legal, enterprise and signatory names agree; a difference goes to a person, never an auto-reject.",
    basis: "Prevents binding a connection to the wrong legal entity (illustrative)." },
  { id: "KYC_PINCODE_MATCH", version: RULE_VERSION, kind: "kyc", title: "Pincode agreement",
    checks: "Pincode on the address proof matches the GST certificate; a difference asks for confirmation.", basis: KYC_NOTE },
  { id: "KYC_ADDRESS_FRESH", version: RULE_VERSION, kind: "kyc", title: "Address proof is recent",
    checks: "Address proof is 90 days old or less, measured from the demo date.", basis: KYC_NOTE },
  { id: "KYC_ID_VALID", version: RULE_VERSION, kind: "kyc", title: "Signatory ID not expired",
    checks: "The authorised signatory's ID is within its validity date.", basis: KYC_NOTE },
];

export const ELIGIBILITY_RULES = RULE_REGISTRY.filter((r) => r.kind === "eligibility");

export function getRule(id: string): RuleEntry | undefined {
  return RULE_REGISTRY.find((r) => r.id === id);
}
