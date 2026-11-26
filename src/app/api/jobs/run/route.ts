import { type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthDb } from "@/server/auth/auth";
import { otpMode } from "@/server/auth/demo";
import { logSafe } from "@/server/logSafe";
import { expirePendingOrders } from "@/server/payments/settle";
import { jsonResponse, validateRequest } from "@/server/routeHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The demo drawer's "Run jobs now". Demo mode only. It can only do what the clock already requires:
 * cancel orders whose payment window has passed.
 */
export async function POST(request: NextRequest) {
  const v = await validateRequest(request, z.object({}), "writes");
  if (!v.ok) return v.response;
  if (otpMode() !== "demo") return jsonResponse({ ok: false, code: "NOT_FOUND" }, 404);
  try {
    const expired = await expirePendingOrders(getAuthDb());
    return jsonResponse({ ok: true, expired: expired.length });
  } catch (error) {
    logSafe.error("Running jobs failed", error);
    return jsonResponse({ ok: false, code: "JOBS_UNAVAILABLE" }, 503);
  }
}
