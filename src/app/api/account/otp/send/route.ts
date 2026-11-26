import { type NextRequest } from "next/server";
import { sendRequestSchema } from "@/lib/accountContract";
import { getAuth, getAuthDb } from "@/server/auth/auth";
import { parseContact } from "@/server/auth/contact";
import { otpMode } from "@/server/auth/demo";
import { sendCode } from "@/server/auth/otp";
import { checkRateLimit, rateLimitResponse } from "@/server/ratelimit";
import { jsonResponse, validateRequest } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const v = await validateRequest(request, sendRequestSchema, "otpSendIp");
  if (!v.ok) return v.response;
  try {
    const contact = parseContact(v.data.channel, v.data.contact);
    if (!contact) return jsonResponse({ ok: false, code: "INVALID_CONTACT" }, 400);
    // Per contact, whatever the IP. The key is the contact's hash.
    const limit = await checkRateLimit(contact.hash, "otpSendContact");
    if (!limit.success) return rateLimitResponse(limit);

    const result = await sendCode({ auth: getAuth(), db: getAuthDb(), mode: otpMode() }, contact, request.headers);
    if (!result.ok) return jsonResponse(result, result.code === "PHONE_DEMO_ONLY" ? 403 : 503);
    return jsonResponse(result);
  } catch (error) {
    logSafe.error("Sending a sign-in code failed", error);
    return jsonResponse({ ok: false, code: "AUTH_UNAVAILABLE" }, 503);
  }
}
