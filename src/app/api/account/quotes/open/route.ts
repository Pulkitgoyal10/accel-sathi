import { type NextRequest } from "next/server";
import { openQuoteRequestSchema } from "@/lib/accountContract";
import { requireSavingAccount } from "@/server/auth/session";
import { openQuote } from "@/server/quotes/savedQuotes";
import { jsonResponse, validateRequest } from "@/server/routeHandler";
import { TRACE_HEADER } from "@/server/decisionTrace";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reopens one of this account's quotes. Someone else's ID and a made-up ID get the same 404. */
export async function POST(request: NextRequest) {
  const v = await validateRequest(request, openQuoteRequestSchema, "writes");
  if (!v.ok) return v.response;
  try {
    const account = await requireSavingAccount(request.headers);
    if (!account.ok) return account.response;
    const opened = await openQuote(account.db, account.userId, v.data.id, v.traceId);
    if (!opened) return jsonResponse({ ok: false, code: "NOT_FOUND" }, 404);
    return jsonResponse({ ...opened, traceId: v.traceId }, 200, { [TRACE_HEADER]: v.traceId });
  } catch (error) {
    logSafe.error("Opening a saved quote failed", error);
    return jsonResponse({ ok: false, code: "AUTH_UNAVAILABLE" }, 503);
  }
}
