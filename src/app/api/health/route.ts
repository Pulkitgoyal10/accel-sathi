import "server-only";

import { type NextRequest } from "next/server";
import { jsonResponse } from "@/server/routeHandler";
import { deepHealth, isHealthTokenValid } from "@/server/deepHealth";
import { checkRateLimit, rateLimitResponse, getClientIp } from "@/server/ratelimit";

export async function GET(request: NextRequest) {
  const clientIp = getClientIp(request);
  const rl = await checkRateLimit(clientIp, "writes");
  if (!rl.success) {
    return rateLimitResponse(rl);
  }

  // Deep check: only with the right token. Anything else gets the same 404 as an unknown route.
  if (request.nextUrl.searchParams.get("deep") === "1") {
    if (!isHealthTokenValid(request.headers.get("x-health-token"))) {
      return jsonResponse({ ok: false, code: "NOT_FOUND" }, 404);
    }
    return jsonResponse(await deepHealth());
  }

  const aiConfigured = Boolean(
    process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY !== "dummy_key_for_build" &&
      process.env.GEMINI_API_KEY !== "test_key"
  );
  const aiModel = process.env.GEMINI_MODEL || "gemini-3.8-flash";

  return jsonResponse({
    ok: true,
    status: "healthy",
    version: "0.1.0",
    demoMode: true,
    aiConfigured,
    aiModel,
  });
}
