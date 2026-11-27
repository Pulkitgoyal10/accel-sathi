import { NextResponse, type NextRequest } from "next/server";
import { impactStatsSchema } from "@/lib/impactContract";
import { NO_STORE_HEADERS, jsonResponse } from "@/server/routeHandler";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/server/ratelimit";
import { getAuthDb } from "@/server/auth/auth";
import { cached } from "@/server/cache";
import { readImpactStats } from "@/server/impactStats";
import { logSafe } from "@/server/logSafe";

export const dynamic = "force-dynamic";

/** GET /api/impact/stats: public counts for /impact, reused for 60 s. Nothing here decides anything. */
export async function GET(request: NextRequest) {
  const limit = await checkRateLimit(getClientIp(request), "feed");
  if (!limit.success) return rateLimitResponse(limit);
  try {
    const stats = await cached("impact:stats", 60, () => readImpactStats(getAuthDb()));
    return jsonResponse(impactStatsSchema.parse({ ok: true, ...stats }));
  } catch (error) {
    logSafe.error("Reading impact stats failed", error);
    return NextResponse.json({ ok: false, code: "UNAVAILABLE" }, { status: 503, headers: NO_STORE_HEADERS });
  }
}
