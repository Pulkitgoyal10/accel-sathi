import { type NextRequest } from "next/server";
import { z } from "zod";
import { jsonResponse } from "@/server/routeHandler";
import { checkRateLimit, rateLimitResponse, getClientIp } from "@/server/ratelimit";
import { verifyOrderToken } from "@/server/tokens";
import { getProductById } from "@/server/data";
import { computeTrackerTimeline } from "@/domain/tracker";
import { logSafe } from "@/server/logSafe";
import type { BundleResult } from "@/domain/bundle";

const TrackerQuerySchema = z.object({
  token: z.string().min(1).max(4096),
  speed: z.enum(["demo"]).optional(),
});

export async function GET(request: NextRequest) {
  const start = Date.now();
  const clientIp = getClientIp(request);

  // Rate limit
  const rl = await checkRateLimit(clientIp, "writes");
  if (!rl.success) {
    return rateLimitResponse(rl);
  }

  const { searchParams } = new URL(request.url);
  const queryParse = TrackerQuerySchema.safeParse({
    token: searchParams.get("token") || undefined,
    speed: searchParams.get("speed") || undefined,
  });

  if (!queryParse.success) {
    return jsonResponse(
      {
        ok: false,
        code: "VALIDATION_FAILED",
        message: "An order token is required to view order tracking.",
        errors: queryParse.error.issues,
      },
      400
    );
  }

  const { token, speed } = queryParse.data;

  const verifyResult = await verifyOrderToken(token);
  if (!verifyResult.valid || !verifyResult.payload) {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_OR_EXPIRED_TOKEN",
        message: "The provided order token is invalid, tampered, or expired.",
      },
      401
    );
  }

  const { payload } = verifyResult;

  // Reconstitute bundle products from exact ID getter
  const items = payload.bundleSummary.map((item) => {
    const product = getProductById(item.id);
    return {
      productId: item.id,
      productName: product?.productName ?? item.id,
      category: product?.category ?? "Connectivity",
      unit: product?.unit ?? "per site",
      quantity: item.qty,
      unitPriceInr: 0,
      totalMonthlyInr: 0,
      oneTimeSetupInr: 0,
      minContractMonths: product?.minContractMonths ?? payload.contractMonths,
      typicalInstallDays: product?.typicalInstallDays ?? 5,
      reason: "Ordered product",
    };
  });

  const pseudoBundle: BundleResult = {
    items,
    held: [],
    additionsForDependency: [],
    monthlyTotalInr: payload.monthlyTotalInr,
    oneTimeSetupInr: payload.setupFeeInr,
    maxContractMonths: payload.contractMonths,
    maxTypicalInstallDays: Math.max(3, ...items.map((i) => i.typicalInstallDays)),
  };

  const timeline = computeTrackerTimeline(pseudoBundle, payload.orderDateIso);

  // Demo speed compression: maps days into accelerated demo seconds
  let demoTimeline = timeline;
  if (speed === "demo") {
    demoTimeline = {
      ...timeline,
      rangeLabel: "10 to 25 seconds (Simulated Demo Speed)",
      milestones: timeline.milestones.map((m) => {
        let compressedSeconds = 0;
        if (m.stageId === "docs_verified") compressedSeconds = 5;
        if (m.stageId === "install_booked") compressedSeconds = 10;
        if (m.stageId === "line_live") compressedSeconds = 25;
        return {
          ...m,
          statusLabel: `${m.statusLabel} [Demo: +${compressedSeconds}s] (Simulated)`,
        };
      }),
    };
  }

  logSafe.request("GET", "/api/tracker", 200, Date.now() - start);

  return jsonResponse({
    ok: true,
    orderId: payload.orderId,
    maskedGstin: payload.maskedGstin,
    maskedUdyam: payload.maskedUdyam,
    monthlyTotalInr: payload.monthlyTotalInr,
    setupFeeInr: payload.setupFeeInr,
    contractMonths: payload.contractMonths,
    speed: speed === "demo" ? "demo_accelerated" : "standard",
    isSimulated: true,
    tracker: demoTimeline,
  });
}
