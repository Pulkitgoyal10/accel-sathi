import { type NextRequest } from "next/server";
import { z } from "zod";
import crypto from "node:crypto";
import { validateRequest, jsonResponse } from "@/server/routeHandler";
import { verifyConsentToken, signOrderToken } from "@/server/tokens";
import { computeTrackerTimeline } from "@/domain/tracker";
import { logSafe } from "@/server/logSafe";
import { recordOrder, isDemandSegment } from "@/server/demandSignal";
import type { BundleResult } from "@/domain/bundle";

const OrderRequestSchema = z.object({
  consentToken: z.string().min(1),
  bundle: z.object({
    items: z.array(z.object({
      productId: z.string(),
      productName: z.string(),
      category: z.string(),
      unit: z.string(),
      quantity: z.number(),
      unitPriceInr: z.number(),
      totalMonthlyInr: z.number(),
      oneTimeSetupInr: z.number(),
      minContractMonths: z.number(),
      typicalInstallDays: z.number(),
      reason: z.string(),
      isDependencyAddition: z.boolean().optional(),
    })),
    held: z.array(z.any()).default([]),
    additionsForDependency: z.array(z.any()).default([]),
    monthlyTotalInr: z.number(),
    oneTimeSetupInr: z.number(),
    maxContractMonths: z.number(),
    maxTypicalInstallDays: z.number(),
  }),
  maskedGstin: z.string().optional(),
  maskedUdyam: z.string().optional(),
  // Business segment, used only for the anonymous demand signal. Never affects the order.
  segment: z.string().optional(),
  orderDateIso: z.string().default(process.env.DEMO_TODAY || "2026-07-15"),
});

export async function POST(request: NextRequest) {
  const start = Date.now();
  const validation = await validateRequest(request, OrderRequestSchema, "writes");
  if (!validation.ok) {
    return validation.response;
  }

  const { consentToken, bundle, maskedGstin, maskedUdyam, segment, orderDateIso } = validation.data;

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

  // 2. Generate signed, self-contained order token
  const randomSuffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  const orderId = `ORD-2026-${randomSuffix}`;

  const bundleSummary = bundle.items.map(i => ({
    id: i.productId,
    qty: i.quantity,
  }));

  const orderToken = await signOrderToken({
    orderId,
    bundleSummary,
    monthlyTotalInr: bundle.monthlyTotalInr,
    setupFeeInr: bundle.oneTimeSetupInr,
    contractMonths: bundle.maxContractMonths,
    orderDateIso,
    maskedGstin,
    maskedUdyam,
  });

  // 3. Generate initial tracker timeline
  const tracker = computeTrackerTimeline(bundle as unknown as BundleResult, orderDateIso);

  // 4. Anonymous demand signal: segment + product IDs + time. Never fails the order.
  if (isDemandSegment(segment)) {
    const productIds = [...new Set(bundle.items.map(i => i.productId))].filter(id => /^P\d\d$/.test(id));
    if (productIds.length > 0) {
      await recordOrder({ segment, productIds, ts: new Date().toISOString() });
    }
  }

  logSafe.request("POST", "/api/order", 200, Date.now() - start);

  return jsonResponse({
    ok: true,
    orderId,
    orderToken,
    tracker,
    trackerUrl: `/api/tracker?token=${orderToken}`,
  });
}
