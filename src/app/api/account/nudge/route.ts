import { type NextRequest } from "next/server";
import { nudgeRequestSchema } from "@/lib/accountContract";
import { getAuth, getAuthDb } from "@/server/auth/auth";
import { decideNudge } from "@/server/nudges/service";
import { jsonResponse, validateRequest } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Which nudge to show now, if any. The rules decide; showing one starts its cooldown. Without a
 * session there is nobody to hold a cooldown for, so nothing is shown.
 */
export async function POST(request: NextRequest) {
  const v = await validateRequest(request, nudgeRequestSchema, "nudge");
  if (!v.ok) return v.response;
  try {
    const session = await getAuth().api.getSession({ headers: request.headers });
    if (!session) return jsonResponse({ ok: true, nudge: null });
    const visitor = { userId: session.user.id, signedIn: !session.user.isAnonymous };
    return jsonResponse({ ok: true, nudge: await decideNudge(getAuthDb(), visitor, v.data) });
  } catch (error) {
    logSafe.error("Nudge lookup failed", error);
    return jsonResponse({ ok: false, code: "NUDGES_UNAVAILABLE" }, 503);
  }
}
