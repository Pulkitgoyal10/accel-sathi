import { type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getAuth, getAuthDb } from "@/server/auth/auth";
import { hasConsent } from "@/server/auth/consent";
import * as s from "@/server/db/schema";
import { latestQuote } from "@/server/quotes/savedQuotes";
import { jsonResponse } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What the home page offers to continue. Guests, and accounts without consent, get nothing. */
export async function GET(request: NextRequest) {
  const empty = (signedIn: boolean) => jsonResponse({ ok: true, signedIn, journey: null, quote: null });
  try {
    // No session cookie: answer without touching the database.
    if (!request.headers.get("cookie")?.includes("session_token")) return empty(false);
    const session = await getAuth().api.getSession({ headers: request.headers });
    if (!session || session.user.isAnonymous) return empty(false);
    const db = getAuthDb();
    const userId = session.user.id;
    if (!(await hasConsent(db, userId, "save_progress"))) return empty(true);
    const [journey] = await db.select({ step: s.journeyStates.step }).from(s.journeyStates).where(eq(s.journeyStates.userId, userId));
    const quote = await latestQuote(db, userId);
    return jsonResponse({
      ok: true,
      signedIn: true,
      journey: journey ?? null,
      quote: quote
        ? {
            id: quote.id,
            monthlyTotalInr: quote.monthlyTotalPaise / 100,
            // The calendar day in India (en-CA writes it as YYYY-MM-DD).
            savedOn: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(quote.createdAt),
            demo: quote.source === "seed",
          }
        : null,
    });
  } catch (error) {
    logSafe.error("Resume lookup failed", error);
    return jsonResponse({ ok: false, code: "AUTH_UNAVAILABLE" }, 503);
  }
}
