import "server-only";
import { randomUUID } from "node:crypto";
import type { NextResponse } from "next/server";
import { computeTrackerTimeline } from "@/domain/tracker";
import { isDemandSegment, recordOrder } from "../demandSignal";
import { kickOutboxRelay } from "../jobs/qstash";
import { logSafe } from "../logSafe";
import { recomputeFromQuoteToken } from "../quoteIntegrity";
import { jsonResponse } from "../routeHandler";
import { signOrderToken } from "../tokens";
import type { AnyPgDb } from "../db/types";
import { createOrder, type CreateOrderInput, type StoredOrder } from "./createOrder";
import { paymentPathFor } from "./paymentPath";

type Input = Omit<CreateOrderInput, "idempotencyKey"> & {
  db: AnyPgDb;
  idempotencyKey: string | null;
  segment?: string;
  startedAt: number;
};

/**
 * Stores the order and answers in the shape the journey already understands: the same signed order
 * token (so /verify and the tracker keep working), plus where to pay.
 */
export async function placeStoredOrder({ db, idempotencyKey, segment, startedAt, ...input }: Input): Promise<NextResponse> {
  try {
    const result = await createOrder(db, { ...input, idempotencyKey: idempotencyKey ?? randomUUID() });
    if (!result.ok) {
      return result.code === "QUOTE_STALE"
        ? jsonResponse({ ok: false, code: result.code, message: "Prices or products changed since this quote. Please refresh your quote." }, 409)
        : jsonResponse({ ok: false, code: result.code, message: "This Idempotency-Key was already used for a different order request. Use a new key." }, 409);
    }

    if (result.created && isDemandSegment(segment)) {
      await recordOrder({ segment, productIds: [...new Set(result.order.items.map((i) => i.productId))], ts: new Date().toISOString() });
    }

    if (result.created) await kickOutboxRelay();

    const body = await responseFor(db, result.order, input.quote);
    logSafe.request("POST", "/api/order", 200, Date.now() - startedAt);
    return jsonResponse(body, 200, result.created ? {} : { "Idempotent-Replay": "true" });
  } catch (error) {
    logSafe.error("Storing an order failed", error);
    return jsonResponse({ ok: false, code: "ORDER_UNAVAILABLE", message: "The order could not be placed. Please try again." }, 503);
  }
}

async function responseFor(db: AnyPgDb, order: StoredOrder, quote: Input["quote"]) {
  const { details } = order;
  const bundleSummary = order.items.map((i) => ({ id: i.productId, qty: i.qty }));
  const { bundle } = recomputeFromQuoteToken({ ...quote, items: bundleSummary });
  const orderToken = await signOrderToken({
    orderId: order.id,
    bundleSummary,
    monthlyTotalInr: details.monthlyTotalInr,
    setupFeeInr: details.setupFeeInr,
    contractMonths: details.contractMonths,
    orderDateIso: details.orderDate,
    billing: details.billing,
    profile: details.profile,
    ruleCodes: details.ruleCodes,
  });
  return {
    ok: true,
    stored: true,
    orderId: order.id,
    status: order.status,
    orderToken,
    tracker: computeTrackerTimeline(bundle, details.orderDate),
    monthlyTotalInr: details.monthlyTotalInr,
    setupFeeInr: details.setupFeeInr,
    contractMonths: details.contractMonths,
    billing: details.billing,
    trackerUrl: `/api/tracker?token=${orderToken}`,
    payUrl: await paymentPathFor(db, order),
  };
}
