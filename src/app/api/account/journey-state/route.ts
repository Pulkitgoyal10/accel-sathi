import { type NextRequest } from "next/server";
import { journeyStateSchema } from "@/server/auth/journeyState";
import { requireSavingAccount } from "@/server/auth/session";
import { jsonResponse, validateRequest } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Saves the signed-in visitor's journey position. No account or no consent means nothing is stored. */
export async function PUT(request: NextRequest) {
  const v = await validateRequest(request, journeyStateSchema, "writes");
  if (!v.ok) return v.response;
  try {
    const account = await requireSavingAccount(request.headers);
    if (!account.ok) return account.response;
    await account.mine.saveJourney({ step: v.data.step, answers: v.data.answers ?? null, items: v.data.items, updatedAt: new Date() });
    return jsonResponse({ ok: true });
  } catch (error) {
    logSafe.error("Saving journey state failed", error);
    return jsonResponse({ ok: false, code: "AUTH_UNAVAILABLE" }, 503);
  }
}
