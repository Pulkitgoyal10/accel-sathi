import { type NextRequest } from "next/server";
import { getAuth } from "@/server/auth/auth";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/server/ratelimit";
import { jsonResponse } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Only these Better Auth endpoints are public. Everything else it ships (the raw email-OTP, password,
 * social and user-update endpoints) would skip our consent, contact hashing and rate limits.
 */
const ALLOWED: Record<string, "GET" | "POST"> = {
  "/api/auth/get-session": "GET",
  "/api/auth/sign-in/anonymous": "POST",
  "/api/auth/sign-out": "POST",
};

async function handle(request: NextRequest, method: "GET" | "POST") {
  const path = request.nextUrl.pathname.replace(/\/+$/, "");
  if (ALLOWED[path] !== method) return jsonResponse({ ok: false, code: "NOT_FOUND" }, 404);
  if (method === "POST") {
    const limit = await checkRateLimit(getClientIp(request), "writes");
    if (!limit.success) return rateLimitResponse(limit);
  }
  try {
    const res = await getAuth().handler(request);
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (error) {
    logSafe.error("Auth request failed", error);
    return jsonResponse({ ok: false, code: "AUTH_UNAVAILABLE" }, 503);
  }
}

export const GET = (request: NextRequest) => handle(request, "GET");
export const POST = (request: NextRequest) => handle(request, "POST");
