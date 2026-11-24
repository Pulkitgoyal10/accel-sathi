/**
 * src/domain/eligibility.ts
 * Pure TypeScript product eligibility evaluation engine.
 * Rules live in the registry (./rules) and are driven entirely by catalogue fields.
 * Never hard-codes product IDs. Zero I/O, zero external dependencies.
 */

import type { Product } from "./catalogue";
import { ELIGIBILITY_RULES, decisionFromPassed, type Decision } from "./rules";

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
  ruleVersion: string;
  code: string;
  message: string;
  passed: boolean;
  decision: Decision;
}

export interface EligibilityResult {
  eligible: boolean;
  reasons: EligibilityReason[];
  fitScore: number; // 0.0 to 1.0 (fit based on targetSegments)
}

/**
 * Evaluates whether a product is eligible for a given business profile and context
 * by running every eligibility rule in RULE_REGISTRY, in registry order.
 *
 * Rules (see ./rules for the code and versions):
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

  for (const rule of ELIGIBILITY_RULES) {
    const verdict = rule.run?.(product, profile, context);
    if (!verdict) continue;
    if (!verdict.passed) eligible = false;
    reasons.push({
      ruleId: rule.id as RuleId,
      ruleVersion: rule.version,
      code: verdict.code,
      message: verdict.message,
      passed: verdict.passed,
      decision: decisionFromPassed(verdict.passed),
    });
  }

  // Fit score (target segments is a fit score, not a hard rule)
  let fitScore = 0.5;
  if (profile.segment && product.targetSegments.includes(profile.segment)) {
    fitScore = 1.0;
  }

  return { eligible, reasons, fitScore };
}
