import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { atomically } from "../db/atomic";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { orderDetailsSchema, type PaymentMethod } from "../orders/createOrder";
import { recomputeFromQuoteToken } from "../quoteIntegrity";
import { getProvider } from "./provider";

export type Payment = typeof s.payments.$inferSelect;

/**
 * The order's one payment intent, made on first need. A failed payment cancels its order, so a retry
 * is a new order with a new intent. The amount is always the order's own recomputed total.
 */
export async function ensureIntent(db: AnyPgDb, order: { id: string; totalPaise: number }, method: PaymentMethod): Promise<Payment> {
  const id = `pay_${order.id}`;
  const [existing] = await db.select().from(s.payments).where(eq(s.payments.id, id));
  if (existing) return existing;
  const provider = getProvider();
  const { intentId } = await provider.createIntent({ orderId: order.id, amountPaise: order.totalPaise });
  await db
    .insert(s.payments)
    .values({ id, orderId: order.id, provider: provider.name, intentId, status: "pending", amountPaise: order.totalPaise, method })
    .onConflictDoNothing();
  const [row] = await db.select().from(s.payments).where(eq(s.payments.id, id));
  return row;
}

/** The intent, only for the account that owns its order. Anyone else gets the same "nothing". */
export async function ownedIntent(db: AnyPgDb, userId: string, intentId: string) {
  const [row] = await db
    .select({ payment: s.payments, order: s.orders })
    .from(s.payments)
    .innerJoin(s.orders, eq(s.payments.orderId, s.orders.id))
    .where(and(eq(s.payments.intentId, intentId), eq(s.orders.userId, userId)))
    .orderBy(desc(s.payments.createdAt))
    .limit(1);
  return row ?? null;
}

/** What each billing choice would charge now, recomputed from the order's items and profile. */
export async function chargesFor(db: AnyPgDb, order: typeof s.orders.$inferSelect) {
  const details = orderDetailsSchema.safeParse(order.details);
  if (!details.success) return null;
  const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, order.id));
  const { quote, matches } = recomputeFromQuoteToken({
    profile: details.data.profile,
    items: items.map((i) => ({ id: i.productId, qty: i.qty })),
    monthlyTotalInr: details.data.monthlyTotalInr,
    oneTimeSetupInr: details.data.setupFeeInr,
    contractMonths: details.data.contractMonths,
  });
  if (!matches) return null;
  const paise = (recurringInr: number) => Math.round((recurringInr + quote.oneTimeSetupInr) * 100);
  return {
    details: details.data,
    monthlyPaise: paise(quote.monthlyTotalInr),
    yearlyPaise: paise(quote.yearlyPlan.annualTotalInr),
    yearlySavingsInr: quote.yearlyPlan.annualSavingsInr,
    discountPercent: quote.yearlyPlan.discountPercent,
  };
}

/** Records the method and billing chosen on the pay page, while the order is still unpaid. */
export async function chooseHowToPay(
  db: AnyPgDb,
  row: NonNullable<Awaited<ReturnType<typeof ownedIntent>>>,
  choice: { method: PaymentMethod; billing: "monthly" | "yearly" }
): Promise<{ amountPaise: number } | null> {
  const charges = await chargesFor(db, row.order);
  if (!charges) return null;
  const amountPaise = choice.billing === "yearly" ? charges.yearlyPaise : charges.monthlyPaise;
  const details = { ...charges.details, billing: choice.billing, paymentMethod: choice.method };
  await atomically(db, (tx) => [
    tx.execute(sql`select id from orders where id = ${row.order.id} for update`),
    tx.execute(sql`update payments set method = ${choice.method}, amount_paise = ${amountPaise} where payments.id = ${row.payment.id} and payments.status = 'pending' and exists (select 1 from orders where orders.id = ${row.order.id} and orders.status = 'PENDING')`),
    tx.update(s.orders).set({ totalPaise: amountPaise, details }).where(and(eq(s.orders.id, row.order.id), eq(s.orders.status, "PENDING"))),
  ]);
  return { amountPaise };
}
