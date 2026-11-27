import { NextResponse, type NextRequest } from "next/server";
import { reviewActionSchema, reviewCaseIdSchema, reviewDetailSchema, reviewQueueSchema } from "@/lib/reviewContract";
import { NO_STORE_HEADERS, jsonResponse, validateRequest } from "@/server/routeHandler";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/server/ratelimit";
import { decideCase, reviewDetail, reviewQueue, reviewerAccount } from "@/server/kyc/review";
import { logSafe } from "@/server/logSafe";

/** Anyone who is not a reviewer gets the same "not found", signed in or not. */
const notFound = () => NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404, headers: NO_STORE_HEADERS });
const broken = (error: unknown) => {
  logSafe.error("Review queue request failed", error);
  return NextResponse.json({ ok: false, code: "UNAVAILABLE" }, { status: 503, headers: NO_STORE_HEADERS });
};

export async function GET(request: NextRequest) {
  const limit = await checkRateLimit(getClientIp(request), "feed");
  if (!limit.success) return rateLimitResponse(limit);
  try {
    const reviewer = await reviewerAccount(request.headers);
    if (!reviewer) return notFound();
    const id = request.nextUrl.searchParams.get("id");
    if (id === null) {
      const cases = await reviewQueue(reviewer.db);
      return jsonResponse(reviewQueueSchema.parse({ ok: true, count: cases.length, cases }));
    }
    const parsed = reviewCaseIdSchema.safeParse(id);
    const detail = parsed.success ? await reviewDetail(reviewer.db, parsed.data) : null;
    return detail ? jsonResponse(reviewDetailSchema.parse({ ok: true, ...detail })) : notFound();
  } catch (error) {
    return broken(error);
  }
}

export async function POST(request: NextRequest) {
  const validation = await validateRequest(request, reviewActionSchema, "writes");
  if (!validation.ok) return validation.response;
  try {
    const reviewer = await reviewerAccount(request.headers);
    if (!reviewer) return notFound();
    const { id, action, reason } = validation.data;
    const done = await decideCase(reviewer.db, reviewer.userId, id, action, reason);
    if (!done) return NextResponse.json({ ok: false, code: "NOT_OPEN" }, { status: 409, headers: NO_STORE_HEADERS });
    return jsonResponse({ ok: true });
  } catch (error) {
    return broken(error);
  }
}
