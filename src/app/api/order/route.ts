import { type NextRequest } from "next/server";
import { OrderRequestSchema } from "@/server/schemas";
import crypto from "node:crypto";
import { validateRequest, jsonResponse } from "@/server/routeHandler";
import { verifyConsentToken, verifyQuoteToken, signOrderToken } from "@/server/tokens";
import { recomputeFromQuoteToken } from "@/server/quoteIntegrity";
import { computeTrackerTimeline } from "@/domain/tracker";
import { logSafe } from "@/server/logSafe";
import { recordOrder, isDemandSegment } from "@/server/demandSignal";
import { readIdempotencyKey, getStoredOrder, claimOrder, type StoredOrderResponse } from "@/server/idempotency";

const REPLAY_HEADERS = { "Idempotent-Replay": "true" };

export async function POST(request: NextRequest) {
  const start = Date.now();
  const validation = await validateRequest(request, OrderRequestSchema, "writes");
  if (!validation.ok) {
    return validation.response;
  }

  // Only tokens and enums are read from the body: never a price, product name or mask.
  const { consentToken, quoteToken, yearly, segment } = validation.data;
  const orderDateIso = process.env.DEMO_TODAY || "2026-07-15";

  // 0. Idempotency: a repeated key returns the stored order and creates nothing new.
  const keyCheck = readIdempotencyKey(request.headers);
  if (!keyCheck.ok) {
    return jsonResponse(
      { ok: false, code: "INVALID_IDEMPOTENCY_KEY", message: "Idempotency-Key must be a UUID v4." },
      400
    );
  }
  const idemKey = keyCheck.key;
  if (idemKey) {
    const stored = await getStoredOrder(idemKey);
    if (stored) {
      logSafe.request("POST", "/api/order", 200, Date.now() - start);
      return jsonResponse(stored, 200, REPLAY_HEADERS);
    }
  }

  // 1. Enforce verified DPDP consent
  const consentResult = await verifyConsentToken(consentToken);
  if (!consentResult.valid) {
    return jsonResponse(
      {
        ok: false,
        code: "CONSENT_INVALID_OR_EXPIRED",
        message: "A valid, active consent token is required to place an order. Please accept the consent terms.",
      },
      401
    );
  }

  // 2. Verify the signed quote, then RECOMPUTE it from the catalogue with the pure rules.
  const quoteResult = await verifyQuoteToken(quoteToken);
  if (!quoteResult.valid || !quoteResult.payload) {
    return jsonResponse(
      {
        ok: false,
        code: "QUOTE_INVALID_OR_EXPIRED",
        message: "This price is no longer valid. Please go back to your quote and refresh it.",
      },
      401
    );
  }
  const recomputed = recomputeFromQuoteToken(quoteResult.payload);
  if (!recomputed.matches) {
    return jsonResponse(
      {
        ok: false,
        code: "QUOTE_STALE",
        message: "Prices or products changed since this quote. Please refresh your quote.",
      },
      409
    );
  }
  const { items: orderedItems } = recomputed.bundle;

  // 3. Generate signed, self-contained order token from the recomputed bundle only
  const randomSuffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  const orderId = `ORD-2026-${randomSuffix}`;

  const bundleSummary = orderedItems.map(i => ({
    id: i.productId,
    qty: i.quantity,
  }));

  const orderToken = await signOrderToken({
    orderId,
    bundleSummary,
    monthlyTotalInr: recomputed.quote.monthlyTotalInr,
    setupFeeInr: recomputed.quote.oneTimeSetupInr,
    contractMonths: recomputed.quote.contractMonths,
    orderDateIso,
    billing: yearly ? "yearly" : "monthly",
  });

  // 4. Generate initial tracker timeline from the recomputed bundle
  const tracker = computeTrackerTimeline(recomputed.bundle, orderDateIso);

  const response: StoredOrderResponse = {
    ok: true,
    orderId,
    orderToken,
    tracker,
    monthlyTotalInr: recomputed.quote.monthlyTotalInr,
    setupFeeInr: recomputed.quote.oneTimeSetupInr,
    contractMonths: recomputed.quote.contractMonths,
    billing: yearly ? "yearly" : "monthly",
    trackerUrl: `/api/tracker?token=${orderToken}`,
  };

  // 5. Claim the key. If a concurrent request with the same key won, return its order instead.
  if (idemKey) {
    const claim = await claimOrder(idemKey, response);
    if (claim && !claim.won) {
      logSafe.request("POST", "/api/order", 200, Date.now() - start);
      return jsonResponse(claim.response, 200, REPLAY_HEADERS);
    }
  }

  // 6. Anonymous demand signal: segment + product IDs + time. Never fails the order.
  //    Only the request that created the order emits it; a replay never reaches this line.
  if (isDemandSegment(segment)) {
    const productIds = [...new Set(orderedItems.map(i => i.productId))].filter(id => /^P\d\d$/.test(id));
    if (productIds.length > 0) {
      await recordOrder({ segment, productIds, ts: new Date().toISOString() });
    }
  }

  logSafe.request("POST", "/api/order", 200, Date.now() - start);

  return jsonResponse(response);
}
