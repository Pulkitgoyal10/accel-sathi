import { type NextRequest } from "next/server";
import { consentRequestSchema, consentResponseSchema } from "@/lib/accountContract";
import { consentStates, setConsent } from "@/server/account/consents";
import { requireAccount } from "@/server/auth/session";
import { jsonResponse, validateRequest } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Switches one consent on or off. Off also removes what was stored because of it. */
export async function POST(request: NextRequest) {
  const v = await validateRequest(request, consentRequestSchema, "writes");
  if (!v.ok) return v.response;
  try {
    const account = await requireAccount(request.headers);
    if (!account.ok) return account.response;
    await setConsent(account.db, account.userId, v.data.purpose, v.data.granted);
    return jsonResponse(consentResponseSchema.parse({ ok: true, consents: await consentStates(account.db, account.userId) }));
  } catch (error) {
    logSafe.error("Changing a consent failed", error);
    return jsonResponse({ ok: false, code: "ACCOUNT_UNAVAILABLE" }, 503);
  }
}
