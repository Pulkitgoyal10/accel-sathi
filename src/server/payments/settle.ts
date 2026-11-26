import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, lte, sql } from "drizzle-orm";
import { logSafe } from "../logSafe";
import { atomically } from "../db/atomic";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import type { WebhookEvent } from "./provider";

interface Settlement {
  orderId: string;
  to: "PAID" | "CANCELLED";
  paymentStatus: "succeeded" | "failed";
  topic: "PaymentCaptured" | "PaymentFailed" | "OrderExpired";
  cancelReason: string | null;
  /** A capture must be for exactly what the order is worth. */
  amountPaise?: number;
  now: Date;
}

/**
 * The statements that move one PENDING order on. They run all together, behind a lock on the order
 * row, and every one of them does nothing unless the order is still PENDING: whichever of two
 * competing settlements locks second changes nothing.
 */
function statements(tx: AnyPgDb, x: Settlement) {
  const at = x.now.toISOString();
  const stillPending = sql`orders.id = ${x.orderId} and orders.status = 'PENDING'${x.amountPaise === undefined ? sql`` : sql` and orders.total_paise = ${x.amountPaise}`}`;
  return [
    tx.execute(sql`update payments set status = ${x.paymentStatus} where payments.order_id = ${x.orderId} and payments.status = 'pending' and exists (select 1 from orders where ${stillPending})`),
    tx.execute(sql`insert into order_events (id, order_id, status, at, event_source) select ${`oev_${randomUUID()}`}, orders.id, ${x.to}, ${at}::timestamptz, 'system' from orders where ${stillPending}`),
    tx.execute(sql`insert into outbox (id, topic, payload, created_at) select ${`obx_${randomUUID()}`}, ${x.topic}, jsonb_build_object('orderId', orders.id), ${at}::timestamptz from orders where ${stillPending}`),
    tx.execute(sql`update orders set status = ${x.to}, cancel_reason = ${x.cancelReason} where ${stillPending}`),
  ];
}

const lockOrder = (tx: AnyPgDb, orderId: string) => tx.execute(sql`select id from orders where id = ${orderId} for update`);

/** Cancels one PENDING order whose payment window has passed. */
async function expireOne(db: AnyPgDb, orderId: string, now: Date): Promise<void> {
  await atomically(db, (tx) => [
    lockOrder(tx, orderId),
    ...statements(tx, { orderId, to: "CANCELLED", paymentStatus: "failed", topic: "OrderExpired", cancelReason: "payment_expired", now }),
  ]);
}

/**
 * Cancels unpaid orders past expires_at. Seeded demo orders are dated around DEMO_TODAY and are left
 * alone. V5a schedules this; until then the demo drawer's "Run jobs now" calls it.
 */
export async function expirePendingOrders(db: AnyPgDb, now = new Date(), onlyOrderId?: string): Promise<string[]> {
  const due = await db
    .select({ id: s.orders.id })
    .from(s.orders)
    .where(and(eq(s.orders.status, "PENDING"), eq(s.orders.source, "live"), lte(s.orders.expiresAt, now), ...(onlyOrderId ? [eq(s.orders.id, onlyOrderId)] : [])))
    .limit(200);
  for (const order of due) await expireOne(db, order.id, now);
  return due.map((o) => o.id);
}

export type WebhookOutcome = "applied" | "duplicate" | "unknown_intent" | "amount_mismatch";

async function seen(db: AnyPgDb, eventId: string) {
  const [row] = await db.select({ id: s.webhookEvents.id }).from(s.webhookEvents).where(eq(s.webhookEvents.providerEventId, eventId));
  return !!row;
}

/** Applies one verified payment event exactly once. */
export async function applyWebhook(db: AnyPgDb, event: WebhookEvent, now = new Date()): Promise<WebhookOutcome> {
  if (await seen(db, event.id)) return "duplicate";
  const [payment] = await db.select().from(s.payments).where(eq(s.payments.intentId, event.intentId));
  if (!payment) return "unknown_intent";
  if (payment.amountPaise !== event.amountPaise) return "amount_mismatch";

  // An order whose window has passed is cancelled first, whether or not the job has run yet.
  await expirePendingOrders(db, now, payment.orderId);

  const captured = event.type === "payment.captured";
  try {
    await atomically(db, (tx) => [
      lockOrder(tx, payment.orderId),
      // The unique provider_event_id makes a second delivery fail here, undoing the whole batch.
      tx.insert(s.webhookEvents).values({ id: `whe_${randomUUID()}`, providerEventId: event.id, body: event, processedAt: now, createdAt: now }),
      ...statements(tx, {
        orderId: payment.orderId,
        to: captured ? "PAID" : "CANCELLED",
        paymentStatus: captured ? "succeeded" : "failed",
        topic: captured ? "PaymentCaptured" : "PaymentFailed",
        cancelReason: captured ? null : "payment_failed",
        amountPaise: event.amountPaise,
        now,
      }),
      // Money captured for an order that was already cancelled is owed back (Simulated).
      ...(captured
        ? [tx.execute(sql`update payments set status = 'refund_due' where payments.id = ${payment.id} and payments.status <> 'succeeded' and exists (select 1 from orders where orders.id = ${payment.orderId} and orders.status = 'CANCELLED')`)]
        : []),
    ]);
  } catch (error) {
    if (await seen(db, event.id)) return "duplicate";
    throw error;
  }
  if (captured) await emptyOrderedFromCart(db, payment.orderId);
  return "applied";
}

/** Once paid, the ordered products leave the account cart. Never fails the payment. */
async function emptyOrderedFromCart(db: AnyPgDb, orderId: string) {
  try {
    await db.execute(sql`delete from cart_items using carts, orders, order_items
      where cart_items.cart_id = carts.id and carts.user_id = orders.user_id and orders.id = ${orderId} and orders.status = 'PAID'
      and order_items.order_id = orders.id and order_items.product_id = cart_items.product_id and cart_items.saved_for_later = false`);
  } catch (error) {
    logSafe.error("Clearing the cart after a payment failed", error);
  }
}
