import { type NextRequest } from "next/server";
import { overviewResponseSchema } from "@/lib/accountContract";
import { consentStates } from "@/server/account/consents";
import { readLimit } from "@/server/account/readRoute";
import { getAuth } from "@/server/auth/auth";
import { otpMode } from "@/server/auth/demo";
import { describeSession } from "@/server/auth/otp";
import { requireAccount } from "@/server/auth/session";
import { getProductById } from "@/server/data";
import { isExpired } from "@/server/quotes/savedQuotes";
import { jsonResponse } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const indiaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

/** What /account and the Privacy Center show. Needs sign-in only, never a consent. */
export async function GET(request: NextRequest) {
  const limited = await readLimit(request);
  if (limited) return limited;
  try {
    const account = await requireAccount(request.headers);
    if (!account.ok) return account.response;
    const [me, quotes, profile, consents] = await Promise.all([
      describeSession({ auth: getAuth(), db: account.db, mode: otpMode() }, request.headers),
      account.mine.quotes(20),
      account.mine.businessProfile(),
      consentStates(account.db, account.userId),
    ]);
    return jsonResponse(
      overviewResponseSchema.parse({
        ok: true,
        user: me.user,
        consents,
        quotes: quotes.map((q) => ({
          id: q.id,
          monthlyTotalInr: q.monthlyTotalPaise / 100,
          savedOn: indiaDay.format(q.createdAt),
          demo: q.source === "seed",
          expired: isExpired(q),
          items: (q.items as { id: string; qty: number }[]).map((i) => ({ name: getProductById(i.id)?.productName ?? i.id, qty: i.qty })),
        })),
        businessProfile: profile
          ? {
              segment: profile.segment,
              employees: profile.employees,
              sites: profile.sites,
              hasGstin: profile.hasGstin,
              gstinStatus: profile.gstinStatus,
              gstinMasked: profile.gstinMasked,
              demo: profile.source === "seed",
            }
          : null,
      })
    );
  } catch (error) {
    logSafe.error("Account overview failed", error);
    return jsonResponse({ ok: false, code: "ACCOUNT_UNAVAILABLE" }, 503);
  }
}
