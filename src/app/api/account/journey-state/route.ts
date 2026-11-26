import { type NextRequest } from "next/server";
import { getAuth, getAuthDb } from "@/server/auth/auth";
import { hasConsent } from "@/server/auth/consent";
import { journeyStateSchema } from "@/server/auth/journeyState";
import * as s from "@/server/db/schema";
import { jsonResponse, validateRequest } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Saves the signed-in visitor's journey position. No account or no consent means nothing is stored. */
export async function PUT(request: NextRequest) {
  const v = await validateRequest(request, journeyStateSchema, "writes");
  if (!v.ok) return v.response;
  try {
    const session = await getAuth().api.getSession({ headers: request.headers });
    if (!session || session.user.isAnonymous) return jsonResponse({ ok: false, code: "SIGN_IN_REQUIRED" }, 401);
    const db = getAuthDb();
    const userId = session.user.id;
    if (!(await hasConsent(db, userId, "save_progress"))) return jsonResponse({ ok: false, code: "CONSENT_REQUIRED" }, 403);
    const row = { step: v.data.step, answers: v.data.answers ?? null, items: v.data.items, updatedAt: new Date() };
    await db.insert(s.journeyStates).values({ userId, ...row }).onConflictDoUpdate({ target: s.journeyStates.userId, set: row });
    return jsonResponse({ ok: true });
  } catch (error) {
    logSafe.error("Saving journey state failed", error);
    return jsonResponse({ ok: false, code: "AUTH_UNAVAILABLE" }, 503);
  }
}
