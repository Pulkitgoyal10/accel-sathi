import { NextResponse, type NextRequest } from "next/server";
import { opsActionSchema, opsQuerySchema, opsSchema } from "@/lib/opsContract";
import { NO_STORE_HEADERS, jsonResponse, validateRequest } from "@/server/routeHandler";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/server/ratelimit";
import { reviewerAccount } from "@/server/kyc/review";
import { opsData, runOpsAction } from "@/server/console/ops";
import { logSafe } from "@/server/logSafe";

/** Anyone who is not a reviewer gets the same "not found", signed in or not. */
const fail = (code: string, status: number) => NextResponse.json({ ok: false, code }, { status, headers: NO_STORE_HEADERS });
const broken = (error: unknown) => {
  logSafe.error("Console operations request failed", error);
  return fail("UNAVAILABLE", 503);
};

export async function GET(request: NextRequest) {
  const limit = await checkRateLimit(getClientIp(request), "feed");
  if (!limit.success) return rateLimitResponse(limit);
  try {
    const reviewer = await reviewerAccount(request.headers);
    if (!reviewer) return fail("NOT_FOUND", 404);
    const query = opsQuerySchema.safeParse({
      status: request.nextUrl.searchParams.get("status"),
      segment: request.nextUrl.searchParams.get("segment"),
    });
    if (!query.success) return fail("INVALID_INPUT", 400);
    return jsonResponse(opsSchema.parse({ ok: true, ...(await opsData(reviewer.db, query.data)) }));
  } catch (error) {
    return broken(error);
  }
}

export async function POST(request: NextRequest) {
  const validation = await validateRequest(request, opsActionSchema, "writes");
  if (!validation.ok) return validation.response;
  try {
    const reviewer = await reviewerAccount(request.headers);
    if (!reviewer) return fail("NOT_FOUND", 404);
    const done = await runOpsAction(reviewer.db, reviewer.userId, validation.data.action, validation.data.id);
    return done ? jsonResponse({ ok: true }) : fail("NOT_ALLOWED", 409);
  } catch (error) {
    return broken(error);
  }
}
