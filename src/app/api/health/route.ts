import { type NextRequest } from "next/server";
import { jsonResponse } from "@/server/routeHandler";
import { checkRateLimit, rateLimitResponse, getClientIp } from "@/server/ratelimit";

export async function GET(request: NextRequest) {
  const clientIp = getClientIp(request);
  const rl = await checkRateLimit(clientIp, "writes");
  if (!rl.success) {
    return rateLimitResponse(rl);
  }

  return jsonResponse({
    ok: true,
    status: "healthy",
    version: "0.1.0",
    demoMode: true,
  });
}
