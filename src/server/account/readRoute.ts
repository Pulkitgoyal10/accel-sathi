import "server-only";
import type { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/server/ratelimit";
import { jsonResponse } from "@/server/routeHandler";

/** The one answer for "not yours" and "does not exist": nothing tells them apart. */
export const notFound = () => jsonResponse({ ok: false, code: "NOT_FOUND" }, 404);

export const RECORD_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The rate limit for account GET routes, which have no body to validate. */
export async function readLimit(request: NextRequest): Promise<NextResponse | null> {
  const limit = await checkRateLimit(getClientIp(request), "accountRead");
  return limit.success ? null : rateLimitResponse(limit);
}
