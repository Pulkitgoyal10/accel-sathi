import { NextResponse, type NextRequest } from "next/server";
import { auditStatusSchema } from "@/lib/reviewContract";
import { NO_STORE_HEADERS, jsonResponse } from "@/server/routeHandler";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/server/ratelimit";
import { getAuthDb } from "@/server/auth/auth";
import { verifyAuditLog } from "@/server/auditVerify";
import { logSafe } from "@/server/logSafe";

export const dynamic = "force-dynamic";

const REUSE_MS = 60_000;
let last: { at: number; intact: boolean; entries: number } | null = null;

/** The public line on /trust: whether the chain is intact and how long it is. No rows, no IDs. */
export async function GET(request: NextRequest) {
  const limit = await checkRateLimit(getClientIp(request), "feed");
  if (!limit.success) return rateLimitResponse(limit);
  try {
    if (!last || Date.now() - last.at > REUSE_MS) {
      const check = await verifyAuditLog(getAuthDb());
      last = { at: Date.now(), intact: check.intact, entries: check.entries };
    }
    return jsonResponse(auditStatusSchema.parse({ ok: true, intact: last.intact, entries: last.entries, checkedAt: new Date(last.at).toISOString() }));
  } catch (error) {
    logSafe.error("Reading the audit status failed", error);
    return NextResponse.json({ ok: false, code: "UNAVAILABLE" }, { status: 503, headers: NO_STORE_HEADERS });
  }
}
