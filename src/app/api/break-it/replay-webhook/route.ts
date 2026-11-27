import { type NextRequest } from "next/server";
import { z } from "zod";
import { replayReportSchema } from "@/lib/breakItContract";
import { getAuthDb } from "@/server/auth/auth";
import { replayCapturedPayment } from "@/server/breakit/replayWebhook";
import { logSafe } from "@/server/logSafe";
import { getProvider } from "@/server/payments/provider";
import { jsonResponse, validateRequest } from "@/server/routeHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** No input at all: the event, the payment and the order are chosen by the server. */
export async function POST(request: NextRequest) {
  const v = await validateRequest(request, z.strictObject({}), "writes");
  if (!v.ok) return v.response;
  try {
    if (getProvider().name !== "mock") return jsonResponse({ ok: false, code: "NOT_FOUND" }, 404);
    const report = await replayCapturedPayment(getAuthDb());
    return report ? jsonResponse(replayReportSchema.parse(report)) : jsonResponse({ ok: false, code: "NO_DEMO_PAYMENT" }, 503);
  } catch (error) {
    logSafe.error("The webhook replay demonstration failed", error);
    return jsonResponse({ ok: false, code: "UNAVAILABLE" }, 503);
  }
}
