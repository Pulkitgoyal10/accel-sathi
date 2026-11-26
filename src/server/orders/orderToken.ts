import "server-only";
import { signOrderToken } from "../tokens";
import { orderDetailsSchema } from "./createOrder";

/** A signed order token for a stored order, so /verify can check it. Null for rows without details. */
export async function orderTokenFor(order: { id: string; details: unknown }, items: { productId: string; qty: number }[]) {
  const parsed = orderDetailsSchema.safeParse(order.details);
  if (!parsed.success) return null;
  const d = parsed.data;
  return signOrderToken({
    orderId: order.id,
    bundleSummary: items.map((i) => ({ id: i.productId, qty: i.qty })),
    monthlyTotalInr: d.monthlyTotalInr,
    setupFeeInr: d.setupFeeInr,
    contractMonths: d.contractMonths,
    orderDateIso: d.orderDate,
    billing: d.billing,
    profile: d.profile,
    ruleCodes: d.ruleCodes,
  });
}
