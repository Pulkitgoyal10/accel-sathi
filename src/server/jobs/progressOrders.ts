import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { dueSteps, PROGRESS_STEPS, type ProgressStep } from "@/domain/progress";
import { atomically } from "../db/atomic";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { orderTimeline } from "../orders/milestones";

const DEFAULT_SIM_DAY_SECONDS = 60;

/** How long one simulated installation day lasts in real time. */
export function simDayMs(): number {
  const seconds = Number(process.env.SIM_DAY_SECONDS);
  return (Number.isFinite(seconds) && seconds > 0 ? seconds : DEFAULT_SIM_DAY_SECONDS) * 1000;
}

/** One step, written whole. Does nothing unless the order is still where the step starts. */
async function advance(db: AnyPgDb, orderId: string, step: ProgressStep, now: Date) {
  const at = now.toISOString();
  const still = sql`orders.id = ${orderId} and orders.status = ${step.from}`;
  await atomically(db, (tx) => [
    tx.execute(sql`select id from orders where id = ${orderId} for update`),
    tx.execute(sql`insert into order_events (id, order_id, status, at, event_source) select ${`oev_${randomUUID()}`}, orders.id, ${step.to}, ${at}::timestamptz, 'sim' from orders where ${still}`),
    tx.execute(sql`insert into outbox (id, topic, payload, created_at) select ${`obx_${randomUUID()}`}, 'StatusChanged', jsonb_build_object('orderId', orders.id, 'status', ${step.to}::text), ${at}::timestamptz from orders where ${still}`),
    tx.execute(sql`update orders set status = ${step.to} where ${still}`),
  ]);
}

export interface ProgressOptions {
  now?: Date;
  simDayMs?: number;
  /** The demo drawer only: move this user's own orders one step each, without waiting for the clock. */
  fastForwardUserId?: string;
}

/** Moves paid orders along PAID → CONFIRMED → INSTALLING → LIVE. Seeded demo orders are left alone. */
export async function progressOrders(db: AnyPgDb, options: ProgressOptions = {}) {
  const { now = new Date(), fastForwardUserId } = options;
  const dayMs = options.simDayMs ?? simDayMs();
  const open = await db
    .select({ id: s.orders.id, status: s.orders.status, details: s.orders.details })
    .from(s.orders)
    .where(
      and(
        eq(s.orders.source, "live"),
        inArray(s.orders.status, PROGRESS_STEPS.map((p) => p.from)),
        ...(fastForwardUserId ? [eq(s.orders.userId, fastForwardUserId)] : [])
      )
    )
    .orderBy(asc(s.orders.createdAt))
    .limit(200);

  let moved = 0;
  for (const order of open) {
    let steps: ProgressStep[];
    if (fastForwardUserId) {
      steps = PROGRESS_STEPS.filter((p) => p.from === order.status);
    } else {
      const [paid] = await db
        .select({ at: s.orderEvents.at })
        .from(s.orderEvents)
        .where(and(eq(s.orderEvents.orderId, order.id), eq(s.orderEvents.status, "PAID")))
        .limit(1);
      if (!paid) continue;
      const items = await db.select({ productId: s.orderItems.productId, qty: s.orderItems.qty }).from(s.orderItems).where(eq(s.orderItems.orderId, order.id));
      steps = dueSteps(order.status, orderTimeline(order.details, items), paid.at, now, dayMs);
    }
    for (const step of steps) {
      await advance(db, order.id, step, now);
      moved++;
    }
  }
  return { moved };
}
