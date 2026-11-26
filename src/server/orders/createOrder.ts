import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { appendConsent } from "../auth/consent";
import { atomically } from "../db/atomic";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { recomputeFromQuoteToken, type RecomputeResult } from "../quoteIntegrity";
import { QuoteTokenProfileSchema, RuleCodesSchema, type QuoteTokenPayload } from "../tokens";

/** How long an unpaid order waits for its payment. */
export const PAYMENT_WINDOW_MS = 15 * 60 * 1000;

export type PaymentMethod = (typeof s.PAYMENT_METHODS)[number];

export interface InstallPlace {
  city: string;
  area: string;
}

/** What an order keeps beside its money and items. Enums, counts and the demo install area only. */
export const orderDetailsSchema = z.object({
  billing: z.enum(["monthly", "yearly"]),
  paymentMethod: z.enum(s.PAYMENT_METHODS).nullable(),
  install: z.object({ city: z.string(), area: z.string() }).nullable(),
  profile: QuoteTokenProfileSchema,
  ruleCodes: RuleCodesSchema,
  monthlyTotalInr: z.number().int().min(0),
  setupFeeInr: z.number().int().min(0),
  contractMonths: z.number().int().min(0),
  orderDate: z.string(),
});
export type OrderDetails = z.infer<typeof orderDetailsSchema>;

export interface CreateOrderInput {
  userId: string;
  /** The client's Idempotency-Key. Only a hash of it, bound to this user, is stored. */
  idempotencyKey: string;
  /** Hash of the validated request body: the same key may not be used for another body. */
  requestHash: string;
  /** A quote token this server already verified. Its prices are checked against a fresh recompute. */
  quote: QuoteTokenPayload;
  billing: "monthly" | "yearly";
  paymentMethod: PaymentMethod | null;
  install: InstallPlace | null;
  orderDate: string;
  now?: Date;
}

export interface StoredOrder {
  id: string;
  status: (typeof s.ORDER_STATUSES)[number];
  totalPaise: number;
  expiresAt: Date | null;
  details: OrderDetails;
  items: { productId: string; qty: number; unitPaise: number }[];
}

export type CreateOrderResult =
  | { ok: true; created: boolean; order: StoredOrder; recomputed: RecomputeResult | null }
  | { ok: false; code: "QUOTE_STALE" | "IDEMPOTENCY_KEY_REUSED" };

const scopedKey = (userId: string, key: string) => createHash("sha256").update(`${userId}:${key}`).digest("hex");

/** The order this key already made, if any: the same answer again, or a refusal for another body. */
async function replayOf(db: AnyPgDb, userId: string, key: string, requestHash: string): Promise<CreateOrderResult | null> {
  const [row] = await db
    .select()
    .from(s.orders)
    .where(and(eq(s.orders.idempotencyKey, key), eq(s.orders.userId, userId)));
  if (!row) return null;
  if (row.requestHash !== requestHash) return { ok: false, code: "IDEMPOTENCY_KEY_REUSED" };
  const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, row.id)).orderBy(s.orderItems.id);
  return {
    ok: true,
    created: false,
    recomputed: null,
    order: {
      id: row.id,
      status: row.status,
      totalPaise: row.totalPaise,
      expiresAt: row.expiresAt,
      details: orderDetailsSchema.parse(row.details),
      items: items.map((i) => ({ productId: i.productId, qty: i.qty, unitPaise: i.unitPaise })),
    },
  };
}

/**
 * The only way a live order is made. Items and money come from buildBundle + quote() here, never
 * from a request. The order, its items, its first event and its outbox row are written together.
 */
export async function createOrder(db: AnyPgDb, input: CreateOrderInput): Promise<CreateOrderResult> {
  const { userId, requestHash, now = new Date() } = input;
  const key = scopedKey(userId, input.idempotencyKey);
  const earlier = await replayOf(db, userId, key, requestHash);
  if (earlier) return earlier;

  const recomputed = recomputeFromQuoteToken(input.quote);
  if (!recomputed.matches) return { ok: false, code: "QUOTE_STALE" };
  const q = recomputed.quote;

  const recurringInr = input.billing === "yearly" ? q.yearlyPlan.annualTotalInr : q.monthlyTotalInr;
  const order: StoredOrder = {
    id: `ORD-2026-${randomBytes(4).toString("hex").toUpperCase()}`,
    status: "PENDING",
    // The first charge: the first month (or year) plus the one-time setup fee.
    totalPaise: Math.round((recurringInr + q.oneTimeSetupInr) * 100),
    expiresAt: new Date(now.getTime() + PAYMENT_WINDOW_MS),
    details: orderDetailsSchema.parse({
      billing: input.billing,
      paymentMethod: input.paymentMethod,
      install: input.install,
      profile: input.quote.profile,
      ruleCodes: input.quote.ruleCodes,
      monthlyTotalInr: q.monthlyTotalInr,
      setupFeeInr: q.oneTimeSetupInr,
      contractMonths: q.contractMonths,
      orderDate: input.orderDate,
    }),
    items: recomputed.bundle.items.map((i) => ({ productId: i.productId, qty: i.quantity, unitPaise: Math.round(i.unitPriceInr * 100) })),
  };

  await appendConsent(db, userId, "order_processing", true, now);

  try {
    await atomically(db, (tx) => [
      tx.insert(s.orders).values({
        id: order.id,
        userId,
        idempotencyKey: key,
        requestHash,
        status: order.status,
        totalPaise: order.totalPaise,
        details: order.details,
        quoteTraceId: input.quote.traceId,
        expiresAt: order.expiresAt,
        createdAt: now,
      }),
      tx.insert(s.orderItems).values(order.items.map((i, n) => ({ id: `${order.id}_i${String(n).padStart(2, "0")}`, orderId: order.id, ...i }))),
      tx.insert(s.orderEvents).values({ id: `oev_${randomUUID()}`, orderId: order.id, status: "PENDING", at: now, eventSource: "system" }),
      tx.insert(s.outbox).values({ id: `obx_${randomUUID()}`, topic: "OrderCreated", payload: { orderId: order.id }, createdAt: now }),
    ]);
  } catch (error) {
    // Two requests with one key at once: the unique index lets one through. The other gets its answer.
    const winner = await replayOf(db, userId, key, requestHash);
    if (winner) return winner;
    throw error;
  }
  return { ok: true, created: true, order, recomputed };
}
