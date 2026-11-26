import { type NextRequest } from "next/server";
import { OrderRequestSchema } from "@/server/schemas";
import crypto from "node:crypto";
import { validateRequest, jsonResponse } from "@/server/routeHandler";
import { verifyConsentToken, verifyQuoteToken, signOrderToken } from "@/server/tokens";
import { recomputeFromQuoteToken } from "@/server/quoteIntegrity";
import { computeTrackerTimeline } from "@/domain/tracker";
import { signedInAccount } from "@/server/orders/account";
import { placeStoredOrder } from "@/server/orders/placeStoredOrder";
import { logSafe } from "@/server/logSafe";
import { recordOrder, isDemandSegment } from "@/server/demandSignal";
import {
  readIdempotencyKey,
  getStoredOrder,
  claimOrder,
  hashRequestBody,
  type StoredOrderResponse,
} from "@/server/idempotency";

const REPLAY_HEADERS = { "Idempotent-Replay": "true" };

const keyReused = () =>
  jsonResponse(
    {
      ok: false,
      code: "IDEMPOTENCY_KEY_REUSED",
      message: "This Idempotency-Key was already used for a different order request. Use a new key.",
    },
    409
  );

export async function POST(request: NextRequest) {
  const start = Date.now();
  const validation = await validateRequest(request, OrderRequestSchema, "writes");
  if (!validation.ok) {
    return validation.response;
  }

  // Only tokens and enums are read from the body: never a price, product name or mask.
  const { consentToken, quoteToken, yearly, segment, paymentMethod, install } = validation.data;
  const orderDateIso = process.env.DEMO_TODAY || "2026-07-15";

  // 0. Idempotency key: absent is fine, malformed is refused before anything else runs.
  const keyCheck = readIdempotencyKey(request.headers);
  if (!keyCheck.ok) {
    return jsonResponse(
      { ok: false, code: "INVALID_IDEMPOTENCY_KEY", message: "Idempotency-Key must be a UUID v4." },
      400
    );
  }
  const idemKey = keyCheck.key;
  // Bound to the validated body (R-7): the same key with another body never replays.
  const bodyHash = hashRequestBody(validation.data);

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

  // 2. Verify the signed quote (recomputed after the replay check below).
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

  // 3. Signed in: the order is stored (createOrder), and the database enforces idempotency.
  //    A guest's order stays a signed token only: nothing about it is written to a database.
  const account = await signedInAccount(request.headers);
  if (account) {
    return placeStoredOrder({
      ...account,
      idempotencyKey: idemKey,
      requestHash: bodyHash,
      quote: quoteResult.payload,
      billing: yearly ? "yearly" : "monthly",
      paymentMethod: paymentMethod ?? null,
      install: install ?? null,
      segment,
      orderDate: orderDateIso,
      startedAt: start,
    });
  }
  // The checkout page sends an install place. It must never quietly get an order that is not stored.
  if (install) {
    return jsonResponse({ ok: false, code: "SIGN_IN_REQUIRED", message: "Sign in to check out." }, 401);
  }

  // 4. Idempotent replay, only now that both tokens verified (a replay never skips them).
  if (idemKey) {
    const stored = await getStoredOrder(idemKey);
    if (stored) {
      if (stored.bodyHash !== bodyHash) return keyReused();
      logSafe.request("POST", "/api/order", 200, Date.now() - start);
      return jsonResponse(stored.response, 200, REPLAY_HEADERS);
    }
  }

  // 4. Recompute the quote from the catalogue with the pure rules.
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

  // 5. Generate signed, self-contained order token from the recomputed bundle only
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
    // Enums-only profile + rule IDs so /api/verify can recompute this order (R5).
    profile: quoteResult.payload.profile,
    ruleCodes: quoteResult.payload.ruleCodes,
  });

  // 6. Generate initial tracker timeline from the recomputed bundle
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

  // 7. Claim the key. If a concurrent request with the same key won, return its order
  //    instead (or 409 if that request had a different body).
  if (idemKey) {
    const claim = await claimOrder(idemKey, { bodyHash, response });
    if (claim && !claim.won) {
      if (claim.bodyHash !== bodyHash) return keyReused();
      logSafe.request("POST", "/api/order", 200, Date.now() - start);
      return jsonResponse(claim.response, 200, REPLAY_HEADERS);
    }
  }

  // 8. Anonymous demand signal: segment + product IDs + time. Never fails the order.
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
