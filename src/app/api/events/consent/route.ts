import { type NextRequest } from "next/server";
import { analyticsConsentSchema } from "@/lib/funnel";
import { jsonResponse, validateRequest } from "@/server/routeHandler";
import { getAuth, getAuthDb } from "@/server/auth/auth";
import { setConsent } from "@/server/account/consents";
import { logSafe } from "@/server/logSafe";

/** The consent banner's answer, written to the ledger. Works for anonymous and signed-in visitors. */
export async function POST(request: NextRequest) {
  const v = await validateRequest(request, analyticsConsentSchema, "writes");
  if (!v.ok) return v.response;
  try {
    const session = await getAuth().api.getSession({ headers: request.headers });
    if (!session) return jsonResponse({ ok: false, code: "NO_SESSION" }, 401);
    await setConsent(getAuthDb(), session.user.id, "analytics", v.data.granted);
    return jsonResponse({ ok: true });
  } catch (error) {
    logSafe.error("Saving the analytics consent failed", error);
    return jsonResponse({ ok: false, code: "UNAVAILABLE" }, 503);
  }
}
