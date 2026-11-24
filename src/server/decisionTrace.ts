import "server-only";

import type { Product } from "@/domain/catalogue";
import type { BundleResult } from "@/domain/bundle";
import { evaluate, type BusinessProfile } from "@/domain/eligibility";
import type { KycEvaluationResult } from "@/domain/kyc";
import { getRule, kycDecision } from "@/domain/rules";
import { logSafe, type DecisionOutcome } from "./logSafe";

/** Header that carries the trace ID back to the client. */
export const TRACE_HEADER = "x-trace-id";

/**
 * Rule outcomes for a quote: every eligibility reason for each product in the bundle
 * (all passed, by construction) and each failing reason for each held-back product.
 * Codes and product IDs only.
 */
export function bundleOutcomes(
  bundle: BundleResult,
  profile: BusinessProfile,
  catalogue: Product[]
): DecisionOutcome[] {
  const outcomes: DecisionOutcome[] = [];
  const bundleProductIds = bundle.items.map((i) => i.productId);
  for (const item of bundle.items) {
    const product = catalogue.find((p) => p.productId === item.productId);
    if (!product) continue;
    for (const r of evaluate(product, profile, { bundleProductIds }).reasons) {
      outcomes.push({ ruleId: r.ruleId, ruleVersion: r.ruleVersion, productId: item.productId, decision: r.decision });
    }
  }
  for (const h of bundle.held) {
    for (const r of h.reasons) {
      outcomes.push({ ruleId: r.ruleId, ruleVersion: r.ruleVersion, productId: h.productId, decision: r.decision });
    }
  }
  return outcomes;
}

/** Rule outcomes for a KYC evaluation: one per document check. No names, no values, no applicant ID. */
export function kycOutcomes(result: KycEvaluationResult): DecisionOutcome[] {
  return result.documentChecks.map((c) => ({
    ruleId: c.ruleId,
    ruleVersion: getRule(c.ruleId)?.version ?? "unknown",
    decision: kycDecision(c.status),
  }));
}

export function logDecision(traceId: string, route: string, outcomes: DecisionOutcome[]): void {
  logSafe.decision({ traceId, route, outcomes });
}
