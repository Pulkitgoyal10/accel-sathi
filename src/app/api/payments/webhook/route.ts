import { type NextRequest } from "next/server";
import { getAuthDb } from "@/server/auth/auth";
import { kickOutboxRelay } from "@/server/jobs/qstash";
import { logSafe } from "@/server/logSafe";
import { getProvider, WEBHOOK_SIGNATURE_HEADER } from "@/server/payments/provider";
import { applyWebhook } from "@/server/payments/settle";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/server/ratelimit";
import { jsonResponse, MAX_BODY_BYTES } from "@/server/routeHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Payment events. The signature is checked over the raw bytes before they are parsed, an event is
 * applied once, and a repeat is answered 200 so the sender stops retrying.
 */
export async function POST(request: NextRequest) {
  const limited = await checkRateLimit(getClientIp(request), "webhook");
  if (!limited.success) return rateLimitResponse(limited);
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) return jsonResponse({ ok: false, code: "PAYLOAD_TOO_LARGE" }, 413);
    const event = getProvider().verifyWebhook(raw, request.headers.get(WEBHOOK_SIGNATURE_HEADER));
    if (!event) return jsonResponse({ ok: false, code: "INVALID_SIGNATURE" }, 400);
    const outcome = await applyWebhook(getAuthDb(), event);
    if (outcome === "unknown_intent") return jsonResponse({ ok: false, code: "UNKNOWN_INTENT" }, 404);
    if (outcome === "amount_mismatch") return jsonResponse({ ok: false, code: "AMOUNT_MISMATCH" }, 400);
    if (outcome === "applied") await kickOutboxRelay();
    return jsonResponse({ ok: true, outcome });
  } catch (error) {
    logSafe.error("Payment webhook failed", error);
    return jsonResponse({ ok: false, code: "WEBHOOK_UNAVAILABLE" }, 503);
  }
}
