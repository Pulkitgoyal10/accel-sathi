import "server-only";

import type { Product } from "@/domain/catalogue";
import { buildBundle, type BundleResult } from "@/domain/bundle";
import type { BusinessProfile } from "@/domain/eligibility";
import { quote, type QuoteResult } from "@/domain/quote";
import { getProductById } from "@/server/data";
import type { DecisionOutcome } from "@/server/logSafe";
import {
  QUOTE_GSTIN_STATUSES,
  QUOTE_SEGMENTS,
  signQuoteToken,
  type OrderTokenPayload,
  type QuoteTokenPayload,
  type QuoteTokenProfile,
} from "@/server/tokens";

/**
 * The one price mode a signed quote may use. The client never chooses it (finding R-13).
 */
export const SIGNED_PRICE_MODE = "mid" as const;

/**
 * Reduces a profile to the enums and integers buildBundle needs for eligibility and
 * quantities. Unknown segment -> omitted; unknown GSTIN status -> null. Neither changes
 * a recompute: only "Active" passes R_GSTIN, and segment only affects fit and reason text.
 */
export function toQuoteProfile(profile: BusinessProfile): QuoteTokenProfile {
  const segment = (QUOTE_SEGMENTS as readonly string[]).includes(profile.segment ?? "")
    ? (profile.segment as QuoteTokenProfile["segment"])
    : undefined;
  const gstinStatus = (QUOTE_GSTIN_STATUSES as readonly string[]).includes(profile.gstinStatus ?? "")
    ? (profile.gstinStatus as QuoteTokenProfile["gstinStatus"])
    : null;
  return {
    cityTier: profile.cityTier === 1 ? 1 : 2,
    employeeCount: Math.max(1, Math.min(500, Math.trunc(profile.employeeCount))),
    numSites: Math.max(1, Math.min(100, Math.trunc(profile.numSites))),
    hasGstin: profile.hasGstin === true,
    gstinStatus,
    ...(segment ? { segment } : {}),
  };
}

/** Unique rule IDs from the same outcome list decisionTrace logs, in first-seen order. */
export function ruleCodesFrom(outcomes: DecisionOutcome[]): string[] {
  return [...new Set(outcomes.map((o) => o.ruleId))];
}

/** Signs a quote token for a bundle the rules just built (always at SIGNED_PRICE_MODE). */
export async function issueQuoteToken(
  bundle: BundleResult,
  profile: BusinessProfile,
  outcomes: DecisionOutcome[],
  traceId: string
): Promise<string | undefined> {
  if (bundle.items.length === 0) return undefined;
  const q = quote(bundle);
  const payload: QuoteTokenPayload = {
    v: 1,
    profile: toQuoteProfile(profile),
    items: bundle.items.map((i) => ({ id: i.productId, qty: i.quantity })),
    monthlyTotalInr: q.monthlyTotalInr,
    oneTimeSetupInr: q.oneTimeSetupInr,
    contractMonths: q.contractMonths,
    maxTypicalInstallDays: bundle.maxTypicalInstallDays,
    ruleCodes: ruleCodesFrom(outcomes),
    traceId,
  };
  return signQuoteToken(payload);
}

export interface RecomputeResult {
  bundle: BundleResult;
  quote: QuoteResult;
  /** True when the catalogue today gives exactly the items, quantities and totals that were signed. */
  matches: boolean;
}

function itemKey(items: { id: string; qty: number }[]): string {
  return items.map((i) => `${i.id}x${i.qty}`).sort().join(",");
}

/** The signed fields a recompute needs. A full QuoteTokenPayload satisfies it. */
export type RecomputeInput = Pick<
  QuoteTokenPayload,
  "profile" | "items" | "monthlyTotalInr" | "oneTimeSetupInr" | "contractMonths"
>;

/**
 * Maps a verified order token onto the recompute input (R5 /api/verify). Order tokens
 * signed before R5 carry no profile, so they cannot be recomputed: returns null.
 */
export function recomputeInputFromOrder(order: OrderTokenPayload): RecomputeInput | null {
  if (!order.profile || order.bundleSummary.length === 0) return null;
  return {
    profile: order.profile,
    items: order.bundleSummary.map((i) => ({ id: i.id, qty: i.qty })),
    monthlyTotalInr: order.monthlyTotalInr,
    oneTimeSetupInr: order.setupFeeInr,
    contractMonths: order.contractMonths,
  };
}

/**
 * Re-runs the pure rules on a verified quote token. Prices, names and quantities all come
 * from the catalogue and the token's profile; nothing comes from a request body.
 * /api/order and /api/verify both call this one function, so they can never disagree.
 */
export function recomputeFromQuoteToken(token: RecomputeInput): RecomputeResult {
  const productIds = token.items.map((i) => i.id);
  const catalogue: Product[] = productIds
    .map((id) => getProductById(id))
    .filter((p): p is Product => p !== null);
  const quantities: Record<string, number> = Object.fromEntries(token.items.map((i) => [i.id, i.qty]));

  const bundle = buildBundle(token.profile, { productIds }, {
    catalogue,
    priceMode: SIGNED_PRICE_MODE,
    quantities,
  });
  const q = quote(bundle);

  const matches =
    catalogue.length === productIds.length &&
    bundle.held.length === 0 &&
    q.monthlyTotalInr === token.monthlyTotalInr &&
    q.oneTimeSetupInr === token.oneTimeSetupInr &&
    q.contractMonths === token.contractMonths &&
    itemKey(bundle.items.map((i) => ({ id: i.productId, qty: i.quantity }))) === itemKey(token.items);

  return { bundle, quote: q, matches };
}
