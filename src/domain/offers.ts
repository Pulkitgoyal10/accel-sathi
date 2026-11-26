/**
 * src/domain/offers.ts
 * Which offers to show for a cart. Campaign documents (passed in) only choose words and when they
 * appear. Every figure comes from the quote, and only two kinds of offer carry money: the yearly
 * discount (a real rule) and a waiver that a price rule in offerRules.ts already applied.
 * Pure TypeScript. Zero I/O.
 */

import { z } from "zod";
import type { BusinessProfile } from "./eligibility";
import type { QuoteResult } from "./quote";

const words = z.object({ en: z.string().min(1), hi: z.string().min(1), pa: z.string().min(1) });

export const offerInputSchema = z.object({
  id: z.string(),
  title: words,
  condition: z.record(z.string(), z.unknown()),
  benefit: z.object({ type: z.string(), percent: z.number().optional() }),
  validFrom: z.coerce.date(),
  validTo: z.coerce.date(),
  demo: z.boolean(),
});
export type OfferInput = z.infer<typeof offerInputSchema>;

export interface OfferContext {
  profile: BusinessProfile;
  /** The priced bundle lines. */
  items: { productId: string; category: string }[];
  quote: QuoteResult;
  /** The longest typical install time among the items, in days. */
  maxTypicalInstallDays: number;
  now: Date;
}

export interface ApplicableOffer {
  id: string;
  /** True for everything except the yearly discount: the screen labels it "Demo offer". */
  demo: boolean;
  /** Null for offers worked out by code, whose words are in the app's own translations. */
  title: { en: string; hi: string; pa: string } | null;
  kind: "yearly_saving" | "setup_waived" | "install_slot" | "info";
  ruleId?: string;
  /** Rupees, always taken from the quote. */
  amountInr?: number;
  percent?: number;
  /** ISO date, for install_slot. */
  orderBy?: string;
}

/** Benefits that only inform. Anything else that claims money needs a rule, or it is not shown. */
const INFO_BENEFITS = ["single_invoice", "data_booster", "banner"];

/** Every condition key must be understood and true; an unknown one hides the offer. */
function conditionMet(condition: Record<string, unknown>, ctx: OfferContext): boolean {
  const entries = Object.entries(condition);
  return (
    entries.length > 0 &&
    entries.every(([key, value]) => {
      if (key === "always") return value === true;
      if (key === "hasProduct") return ctx.items.some((i) => i.productId === value);
      if (key === "hasCategory") return ctx.items.some((i) => i.category === value);
      if (key === "minSites") return typeof value === "number" && ctx.profile.numSites >= value;
      // The yearly rule is offered whenever there is something to pay yearly for.
      if (key === "billing") return value === "yearly";
      return false;
    })
  );
}

export const INSTALL_SLOT_DAYS = 3;
const FRIDAY = 5;

/** The next Friday after `now`, as an ISO date. */
export function nextFriday(now: Date): string {
  const ahead = ((FRIDAY - now.getUTCDay() + 7) % 7) || 7;
  return new Date(now.getTime() + ahead * 86_400_000).toISOString().slice(0, 10);
}

export function evaluateOffers(offers: readonly OfferInput[], ctx: OfferContext): ApplicableOffer[] {
  if (ctx.items.length === 0) return [];
  const out: ApplicableOffer[] = [];

  // Applied waivers are shown from the quote itself, whether or not any campaign mentions them.
  for (const w of ctx.quote.appliedOffers) {
    out.push({ id: `rule_${w.ruleId}_${w.productId}`, demo: true, title: null, kind: "setup_waived", ruleId: w.ruleId, amountInr: w.waivedSetupInr });
  }

  for (const offer of offers) {
    if (ctx.now < offer.validFrom || ctx.now > offer.validTo || !conditionMet(offer.condition, ctx)) continue;
    const { yearlyPlan } = ctx.quote;
    if (offer.benefit.type === "percent_off") {
      // Shown only while it states the very percentage the rules apply.
      if (offer.benefit.percent === yearlyPlan.discountPercent && yearlyPlan.annualSavingsInr > 0) {
        out.push({ id: offer.id, demo: false, title: offer.title, kind: "yearly_saving", amountInr: yearlyPlan.annualSavingsInr, percent: yearlyPlan.discountPercent });
      }
    } else if (INFO_BENEFITS.includes(offer.benefit.type)) {
      out.push({ id: offer.id, demo: true, title: offer.title, kind: "info" });
    }
  }

  // From the tracker's own estimate: only a bundle that installs this fast can promise the slot.
  if (ctx.maxTypicalInstallDays > 0 && ctx.maxTypicalInstallDays <= INSTALL_SLOT_DAYS) {
    out.push({ id: "install_slot", demo: true, title: null, kind: "install_slot", orderBy: nextFriday(ctx.now) });
  }
  return out;
}
