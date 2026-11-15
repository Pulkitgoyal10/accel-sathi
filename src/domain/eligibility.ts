/**
 * src/domain/eligibility.ts
 * Pure TypeScript product eligibility evaluation engine.
 * Rules are driven entirely by catalogue fields. Never hard-codes product IDs.
 * Zero I/O, zero external dependencies.
 */

import type { Product } from "./catalogue";

export interface BusinessProfile {
  city?: string;
  cityTier: number; // 1 or 2
  employeeCount: number;
  numSites: number;
  hasGstin: boolean;
  gstinStatus?: "Active" | "Cancelled" | "Suspended" | "NotFound" | string | null;
  hasUdyam?: boolean;
  segment?: string; // "micro" | "prof" | "multi" | "mfg"
  annualTurnoverBand?: string;
}

export interface EvaluationContext {
  bundleProductIds?: string[];
  checkDependencies?: boolean; // defaults to true if bundleProductIds is provided
  selectedContractMonths?: number;
}

export type RuleId = "R_TIER" | "R_EMP" | "R_SITES" | "R_GSTIN" | "R_DEP" | "R_TERM";

export interface EligibilityReason {
  ruleId: RuleId;
  code: string;
  message: string;
  passed: boolean;
}

export interface EligibilityResult {
  eligible: boolean;
  reasons: EligibilityReason[];
  fitScore: number; // 0.0 to 1.0 (fit based on targetSegments)
}

/**
 * Evaluates whether a product is eligible for a given business profile and context.
 *
 * Rules:
 * - R_TIER: city tier in product.availableCityTiers
 * - R_EMP: profile.employeeCount >= product.minEmployees
 * - R_SITES: profile.numSites >= product.minSites
 * - R_GSTIN: if requires_gstin=Y, requires valid ACTIVE GSTIN (none vs cancelled vs suspended)
 * - R_DEP: requires_one_of needs at least one listed product in the same bundle
 * - R_TERM: minimum contract months
 */
export function evaluate(
  product: Product,
  profile: BusinessProfile,
  context?: EvaluationContext
): EligibilityResult {
  const reasons: EligibilityReason[] = [];
  let eligible = true;

  // ── 1. R_TIER ─────────────────────────────────────────────────────────────
  const tierPassed = product.availableCityTiers.includes(profile.cityTier);
  if (!tierPassed) {
    eligible = false;
    reasons.push({
      ruleId: "R_TIER",
      code: "TIER_NOT_SUPPORTED",
      message: `Product is not available in Tier ${profile.cityTier} cities (available in Tier ${product.availableCityTiers.join(", ")})`,
      passed: false,
    });
  } else {
    reasons.push({
      ruleId: "R_TIER",
      code: "TIER_ELIGIBLE",
      message: `Product available in Tier ${profile.cityTier}`,
      passed: true,
    });
  }

  // ── 2. R_EMP ──────────────────────────────────────────────────────────────
  const empPassed = profile.employeeCount >= product.minEmployees;
  if (!empPassed) {
    eligible = false;
    reasons.push({
      ruleId: "R_EMP",
      code: "MIN_EMPLOYEES_NOT_MET",
      message: `Requires at least ${product.minEmployees} employees (business has ${profile.employeeCount})`,
      passed: false,
    });
  } else {
    reasons.push({
      ruleId: "R_EMP",
      code: "EMPLOYEE_COUNT_ELIGIBLE",
      message: `Employee count (${profile.employeeCount}) meets minimum of ${product.minEmployees}`,
      passed: true,
    });
  }

  // ── 3. R_SITES ────────────────────────────────────────────────────────────
  const sitesPassed = profile.numSites >= product.minSites;
  if (!sitesPassed) {
    eligible = false;
    reasons.push({
      ruleId: "R_SITES",
      code: "MIN_SITES_NOT_MET",
      message: `Requires at least ${product.minSites} sites (business has ${profile.numSites})`,
      passed: false,
    });
  } else {
    reasons.push({
      ruleId: "R_SITES",
      code: "SITES_COUNT_ELIGIBLE",
      message: `Site count (${profile.numSites}) meets minimum of ${product.minSites}`,
      passed: true,
    });
  }

  // ── 4. R_GSTIN ────────────────────────────────────────────────────────────
  if (product.requiresGstin) {
    const hasActiveGstin = profile.hasGstin && profile.gstinStatus === "Active";
    if (!hasActiveGstin) {
      eligible = false;
      if (!profile.hasGstin || profile.gstinStatus === "NotFound" || !profile.gstinStatus) {
        reasons.push({
          ruleId: "R_GSTIN",
          code: "GSTIN_REQUIRED",
          message: "Product requires a verified active GSTIN registration",
          passed: false,
        });
      } else if (profile.gstinStatus === "Cancelled") {
        reasons.push({
          ruleId: "R_GSTIN",
          code: "GSTIN_CANCELLED",
          message: "GSTIN registration is cancelled; cannot activate GSTIN-mandated services",
          passed: false,
        });
      } else if (profile.gstinStatus === "Suspended") {
        reasons.push({
          ruleId: "R_GSTIN",
          code: "GSTIN_SUSPENDED",
          message: "GSTIN registration is suspended; pending tax authority review",
          passed: false,
        });
      } else {
        reasons.push({
          ruleId: "R_GSTIN",
          code: "GSTIN_INACTIVE",
          message: `GSTIN status is ${profile.gstinStatus}; active registration required`,
          passed: false,
        });
      }
    } else {
      reasons.push({
        ruleId: "R_GSTIN",
        code: "GSTIN_ACTIVE",
        message: "Active GSTIN verified",
        passed: true,
      });
    }
  } else {
    reasons.push({
      ruleId: "R_GSTIN",
      code: "GSTIN_OPTIONAL",
      message: "GSTIN is optional for this product",
      passed: true,
    });
  }

  // ── 5. R_DEP ──────────────────────────────────────────────────────────────
  if (product.requiresOneOf && product.requiresOneOf.length > 0) {
    const shouldCheckDeps =
      context?.checkDependencies ?? (context?.bundleProductIds !== undefined);

    if (shouldCheckDeps) {
      const bundleIds = context?.bundleProductIds ?? [];
      const hasPrereq = product.requiresOneOf.some(reqId => bundleIds.includes(reqId));
      if (!hasPrereq) {
        eligible = false;
        reasons.push({
          ruleId: "R_DEP",
          code: "DEPENDENCY_MISSING",
          message: `Requires at least one base connectivity product: ${product.requiresOneOf.join(", ")}`,
          passed: false,
        });
      } else {
        reasons.push({
          ruleId: "R_DEP",
          code: "DEPENDENCY_SATISFIED",
          message: "Prerequisite base connectivity product included",
          passed: true,
        });
      }
    } else {
      // Standalone evaluation (dependencies resolved later during bundle building)
      reasons.push({
        ruleId: "R_DEP",
        code: "DEPENDENCY_DEFERRED",
        message: `Requires base connectivity: ${product.requiresOneOf.join(", ")}`,
        passed: true,
      });
    }
  }

  // ── 6. R_TERM ─────────────────────────────────────────────────────────────
  reasons.push({
    ruleId: "R_TERM",
    code: "CONTRACT_TERM",
    message: `Minimum contract term is ${product.minContractMonths} months`,
    passed: true,
  });

  // ── Fit score (Target segments is a fit score, not a hard rule) ───────────
  let fitScore = 0.5;
  if (profile.segment && product.targetSegments.includes(profile.segment)) {
    fitScore = 1.0;
  }

  return {
    eligible,
    reasons,
    fitScore,
  };
}
