import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { NotificationKind } from "@/domain/notifications";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { notify } from "../notifications/notify";
import { orderTimeline } from "../orders/milestones";

export interface OutboxMessage {
  id: string;
  topic: string;
  payload: unknown;
}

const orderPayload = z.object({ orderId: z.string().min(1), status: z.enum(s.ORDER_STATUSES).optional() });

const BY_TOPIC: Record<string, NotificationKind> = {
  OrderCreated: "order_placed",
  PaymentCaptured: "payment_received",
  PaymentFailed: "payment_failed",
  OrderExpired: "order_cancelled",
};
const BY_STATUS: Record<string, NotificationKind> = { CONFIRMED: "docs_verified", INSTALLING: "install_booked", LIVE: "line_live" };

/**
 * What one outbox row causes. Safe to run more than once. The demand signal and product popularity
 * are NOT recorded here: they were counted once, when the order was placed.
 */
export async function handleOutboxMessage(db: AnyPgDb, message: OutboxMessage, now: Date): Promise<void> {
  const parsed = orderPayload.safeParse(message.payload);
  if (!parsed.success) return;
  const kind = message.topic === "StatusChanged" ? BY_STATUS[parsed.data.status ?? ""] : BY_TOPIC[message.topic];
  if (!kind) return;

  const { orderId } = parsed.data;
  const [order] = await db.select().from(s.orders).where(eq(s.orders.id, orderId));
  if (!order?.userId) return; // deleted since, or a guest's

  const vars: Record<string, string> = { orderId };
  if (kind === "install_booked") {
    const items = await db.select({ productId: s.orderItems.productId, qty: s.orderItems.qty }).from(s.orderItems).where(eq(s.orderItems.orderId, orderId));
    // The date the connection is expected to be installed and live (simulated).
    const date = orderTimeline(order.details, items).find((m) => m.stageId === "line_live")?.expectedDateIso;
    if (!date) return;
    vars.date = date;
  }
  await notify(db, { id: `ntf_${message.id}`, userId: order.userId, kind, vars, link: `/order/${orderId}`, now });
}
