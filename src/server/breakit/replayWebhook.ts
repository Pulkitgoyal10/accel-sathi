import "server-only";

/**
 * Attack A6, the half only the server can do: sign a real "payment captured" event for a demo
 * payment that is ALREADY captured, hand it to the real webhook route twice, and count what changed.
 * It takes no input, only ever picks a seeded demo order that is already live, and cannot move an
 * order or create a payment.
 */
import { randomBytes } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { deliver } from "../payments/mockBank";
import type { WebhookEvent } from "../payments/provider";
import type { ReplayReport } from "@/lib/breakItContract";

async function tally(db: AnyPgDb, orderId: string) {
  const n = sql<number>`count(*)::int`;
  const [[captures], [paidEvents], [order]] = await Promise.all([
    db.select({ n }).from(s.payments).where(and(eq(s.payments.orderId, orderId), eq(s.payments.status, "succeeded"))),
    db.select({ n }).from(s.orderEvents).where(and(eq(s.orderEvents.orderId, orderId), eq(s.orderEvents.status, "PAID"))),
    db.select({ status: s.orders.status }).from(s.orders).where(eq(s.orders.id, orderId)),
  ]);
  return { captures: captures.n, paidEvents: paidEvents.n, status: order.status };
}

async function send(event: WebhookEvent) {
  const res = await deliver(event);
  const body = (await res.json().catch(() => null)) as { outcome?: unknown; code?: unknown } | null;
  return { status: res.status, outcome: String(body?.outcome ?? body?.code ?? "unknown") };
}

/** Null when this database has no captured demo payment to replay. */
export async function replayCapturedPayment(db: AnyPgDb): Promise<ReplayReport | null> {
  const [payment] = await db
    .select({ orderId: s.payments.orderId, intentId: s.payments.intentId, amountPaise: s.payments.amountPaise })
    .from(s.payments)
    .innerJoin(s.orders, eq(s.orders.id, s.payments.orderId))
    .where(and(eq(s.payments.status, "succeeded"), eq(s.orders.status, "LIVE"), eq(s.orders.source, "seed")))
    .orderBy(asc(s.payments.id))
    .limit(1);
  if (!payment) return null;

  const before = await tally(db, payment.orderId);
  const event: WebhookEvent = {
    id: `evt_breakit_${randomBytes(12).toString("hex")}`,
    type: "payment.captured",
    intentId: payment.intentId,
    amountPaise: payment.amountPaise,
  };
  const first = await send(event);
  const replay = await send(event);
  return { ok: true, first, replay, before, after: await tally(db, payment.orderId) };
}
