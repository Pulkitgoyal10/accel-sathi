import "server-only";
import { computeTrackerTimeline } from "@/domain/tracker";
import { recomputeFromQuoteToken } from "../quoteIntegrity";
import { orderDetailsSchema } from "./createOrder";

/** The simulated installation dates of a stored order. Empty for rows without details. */
export function orderMilestones(details: unknown, items: { productId: string; qty: number }[]) {
  const parsed = orderDetailsSchema.safeParse(details);
  if (!parsed.success) return [];
  const d = parsed.data;
  const { bundle } = recomputeFromQuoteToken({
    profile: d.profile,
    items: items.map((i) => ({ id: i.productId, qty: i.qty })),
    monthlyTotalInr: d.monthlyTotalInr,
    oneTimeSetupInr: d.setupFeeInr,
    contractMonths: d.contractMonths,
  });
  return computeTrackerTimeline(bundle, d.orderDate).milestones.map((m) => ({ stageId: m.stageId, date: m.expectedDateIso }));
}
