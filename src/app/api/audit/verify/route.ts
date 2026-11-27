import { NextResponse, type NextRequest } from "next/server";
import { NO_STORE_HEADERS, jsonResponse } from "@/server/routeHandler";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/server/ratelimit";
import { reviewerAccount } from "@/server/kyc/review";
import { verifyAuditLog } from "@/server/auditVerify";
import { logSafe } from "@/server/logSafe";

/** GET /api/audit/verify (reviewer only): {intact, entries, firstBadId?}. */
export async function GET(request: NextRequest) {
  const limit = await checkRateLimit(getClientIp(request), "feed");
  if (!limit.success) return rateLimitResponse(limit);
  try {
    const reviewer = await reviewerAccount(request.headers);
    if (!reviewer) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404, headers: NO_STORE_HEADERS });
    return jsonResponse({ ok: true, ...(await verifyAuditLog(reviewer.db)) });
  } catch (error) {
    logSafe.error("Verifying the audit chain failed", error);
    return NextResponse.json({ ok: false, code: "UNAVAILABLE" }, { status: 503, headers: NO_STORE_HEADERS });
  }
}
