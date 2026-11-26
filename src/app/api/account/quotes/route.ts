import { type NextRequest } from "next/server";
import { saveQuoteRequestSchema } from "@/lib/accountContract";
import { requireSavingAccount } from "@/server/auth/session";
import { saveQuote } from "@/server/quotes/savedQuotes";
import { jsonResponse, validateRequest } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Saves a quote to the account from its signed token. Items and totals are recomputed here. */
export async function POST(request: NextRequest) {
  const v = await validateRequest(request, saveQuoteRequestSchema, "writes");
  if (!v.ok) return v.response;
  try {
    const account = await requireSavingAccount(request.headers);
    if (!account.ok) return account.response;
    const saved = await saveQuote(account.db, account.userId, v.data.quoteToken);
    return jsonResponse(saved, saved.ok ? 200 : 409);
  } catch (error) {
    logSafe.error("Saving a quote failed", error);
    return jsonResponse({ ok: false, code: "AUTH_UNAVAILABLE" }, 503);
  }
}
