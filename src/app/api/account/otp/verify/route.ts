import { type NextRequest } from "next/server";
import { verifyRequestSchema } from "@/lib/accountContract";
import { getAuth, getAuthDb } from "@/server/auth/auth";
import { parseContact } from "@/server/auth/contact";
import { otpMode } from "@/server/auth/demo";
import { verifyCode } from "@/server/auth/otp";
import { mergeGuestCart } from "@/server/cart/accountCart";
import { clearGuestCookie, readGuestId } from "@/server/cart/guestStore";
import { checkRateLimit, rateLimitResponse } from "@/server/ratelimit";
import { jsonResponse, validateRequest } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const v = await validateRequest(request, verifyRequestSchema, "otpVerifyIp");
  if (!v.ok) return v.response;
  try {
    const contact = parseContact(v.data.channel, v.data.contact);
    if (!contact) return jsonResponse({ ok: false, code: "INVALID_CONTACT" }, 400);
    const limit = await checkRateLimit(contact.hash, "otpVerifyContact");
    if (!limit.success) return rateLimitResponse(limit);

    const mode = otpMode();
    // Live mode delivers no codes, so none can be redeemed either (including one left over from demo mode).
    if (mode !== "demo") return jsonResponse({ ok: false, code: "INVALID_OTP" }, 400);
    const result = await verifyCode(
      { auth: getAuth(), db: getAuthDb(), mode },
      contact,
      v.data.code,
      v.data.language,
      request.headers
    );
    if (!result.ok) return jsonResponse(result, result.code === "TOO_MANY_ATTEMPTS" ? 429 : 400);
    const res = jsonResponse({ ok: true, user: result.user });
    // The guest cart joins the account now. If that fails, sign-in still stands and the next cart
    // request merges it.
    const guestId = readGuestId(request);
    if (guestId) {
      try {
        await mergeGuestCart(getAuthDb(), result.userId, guestId);
        clearGuestCookie(res);
      } catch (error) {
        logSafe.error("Merging the guest cart at sign-in failed", error);
      }
    }
    // After the cart cookie: res.cookies rewrites the Set-Cookie header.
    for (const cookie of result.setCookies) res.headers.append("Set-Cookie", cookie);
    return res;
  } catch (error) {
    logSafe.error("Verifying a sign-in code failed", error);
    return jsonResponse({ ok: false, code: "AUTH_UNAVAILABLE" }, 503);
  }
}
