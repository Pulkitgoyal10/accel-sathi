/**
 * src/domain/quote.ts
 * Pure TypeScript transparent quotation, receipt line generation, and payment terms.
 * Zero I/O, zero external framework dependencies.
 */

import type { BundleResult } from "./bundle";

/**
 * The one yearly-plan discount (R3, R-5). Routes never pass a discount, so every quote and
 * every signed token uses this value; no request can choose it.
 */
export const YEARLY_DISCOUNT_PERCENT = 10;

export interface QuoteOptions {
  /** For domain tests only. Routes never set it; the default is YEARLY_DISCOUNT_PERCENT. */
  yearlyDiscountPercent?: number;
  spreadSetupFee?: boolean;
}

export interface ReceiptLineItem {
  productId: string;
  productName: string;
  category: string;
  quantity: number;
  unit: string;
  unitPriceInr: number;
  totalMonthlyInr: number;
  ruleIds: string[];
  reasonKey: string;
  reasonParams: Record<string, string | number>;
}

export interface ReceiptHeldItem {
  productId: string;
  productName: string;
  ruleIds: string[];
  reasonKey: string;
  reasonParams: Record<string, string | number>;
}

export interface SathiReceipt {
  lines: ReceiptLineItem[];
  heldLines: ReceiptHeldItem[];
  totalMonthlyInr: number;
  totalSetupInr: number;
  validForHours: number;
}

export interface YearlyPlanQuote {
  discountPercent: number;
  flag: "pricing to confirm";
  monthlyEquivalentInr: number;
  annualTotalInr: number;
  annualSavingsInr: number;
}

export interface QuoteResult {
  monthlyTotalInr: number;
  gstNote: string;
  oneTimeSetupInr: number;
  setupFeeSpreadMonthlyInr: number;
  contractMonths: number;
  yearlyPlan: YearlyPlanQuote;
  /** Offer rules that changed this price. All are demo offers. */
  appliedOffers: { ruleId: string; productId: string; productName: string; waivedSetupInr: number }[];
  receipt: SathiReceipt;
}

/**
 * Maps a product category and quantity into an i18n reason key.
 */
function getReasonKey(category: string, isDependency?: boolean): string {
  if (isDependency) return "receipt.reason.auto_dependency";
  switch (category) {
    case "Connectivity":
      return "receipt.reason.connectivity_base";
    case "Communication":
      return "receipt.reason.communication_suite";
    case "Cloud & Productivity":
      return "receipt.reason.cloud_productivity";
    case "Security":
      return "receipt.reason.cyber_security";
    case "IoT & Physical":
      return "receipt.reason.iot_monitoring";
    default:
      return "receipt.reason.general_business";
  }
}

/**
 * Computes a transparent, deterministic quote for a given bundle.
 */
export function quote(bundle: BundleResult, options: QuoteOptions = {}): QuoteResult {
  const { yearlyDiscountPercent = YEARLY_DISCOUNT_PERCENT } = options;

  const monthlyTotalInr = bundle.items.reduce((sum, item) => sum + item.totalMonthlyInr, 0);
  const oneTimeSetupInr = bundle.items.reduce((sum, item) => sum + item.oneTimeSetupInr, 0);
  const contractMonths = bundle.maxContractMonths > 0 ? bundle.maxContractMonths : 12;

  // Setup fee amortized spread option
  const setupFeeSpreadMonthlyInr = contractMonths > 0
    ? Math.round(oneTimeSetupInr / contractMonths)
    : 0;

  // Yearly plan: configurable discount (default 10%, flagged 'pricing to confirm')
  const discountMultiplier = Math.max(0, 1 - yearlyDiscountPercent / 100);
  const yearlyMonthlyEquivalent = Math.round(monthlyTotalInr * discountMultiplier);
  const annualTotalInr = yearlyMonthlyEquivalent * 12;
  const annualStandardInr = monthlyTotalInr * 12;
  const annualSavingsInr = Math.max(0, annualStandardInr - annualTotalInr);

  // Sathi Receipt Lines
  const lines: ReceiptLineItem[] = bundle.items.map(item => {
    const ruleIds: string[] = ["R_TIER", "R_EMP", "R_SITES", "R_TERM"];
    if (item.isDependencyAddition) {
      ruleIds.push("R_DEP");
    }
    if (item.offer) {
      ruleIds.push(item.offer.ruleId);
    }

    return {
      productId: item.productId,
      productName: item.productName,
      category: item.category,
      quantity: item.quantity,
      unit: item.unit,
      unitPriceInr: item.unitPriceInr,
      totalMonthlyInr: item.totalMonthlyInr,
      ruleIds,
      reasonKey: getReasonKey(item.category, item.isDependencyAddition),
      reasonParams: {
        productName: item.productName,
        qty: item.quantity,
        unit: item.unit,
      },
    };
  });

  // Held back lines
  const heldLines: ReceiptHeldItem[] = bundle.held.map(h => {
    const failedRuleIds = h.reasons.map(r => r.ruleId);
    const primaryCode = h.reasons[0]?.code ?? "NOT_ELIGIBLE";

    let reasonKey = "receipt.held.general";
    if (primaryCode === "GSTIN_REQUIRED" || primaryCode.startsWith("GSTIN")) {
      reasonKey = "receipt.held.gstin_required";
    } else if (primaryCode === "TIER_NOT_SUPPORTED") {
      reasonKey = "receipt.held.tier_unsupported";
    } else if (primaryCode === "MIN_EMPLOYEES_NOT_MET") {
      reasonKey = "receipt.held.min_employees_not_met";
    } else if (primaryCode === "MIN_SITES_NOT_MET") {
      reasonKey = "receipt.held.min_sites_not_met";
    }

    return {
      productId: h.productId,
      productName: h.productName,
      ruleIds: failedRuleIds,
      reasonKey,
      reasonParams: {
        productName: h.productName,
        code: primaryCode,
      },
    };
  });

  return {
    monthlyTotalInr,
    gstNote: "Prices exclusive of 18% GST (clearly itemised on invoice)",
    oneTimeSetupInr,
    setupFeeSpreadMonthlyInr,
    contractMonths,
    yearlyPlan: {
      discountPercent: yearlyDiscountPercent,
      flag: "pricing to confirm",
      monthlyEquivalentInr: yearlyMonthlyEquivalent,
      annualTotalInr,
      annualSavingsInr,
    },
    appliedOffers: bundle.items.flatMap((i) =>
      i.offer ? [{ ruleId: i.offer.ruleId, productId: i.productId, productName: i.productName, waivedSetupInr: i.offer.waivedSetupInr }] : []
    ),
    receipt: {
      lines,
      heldLines,
      totalMonthlyInr: monthlyTotalInr,
      totalSetupInr: oneTimeSetupInr,
      validForHours: 48,
    },
  };
}
