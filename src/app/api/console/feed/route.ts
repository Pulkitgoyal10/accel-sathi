import { type NextRequest } from "next/server";
import { checkRateLimit, rateLimitResponse, getClientIp } from "@/server/ratelimit";
import { jsonResponse } from "@/server/routeHandler";
import { getFeed, demandSource } from "@/server/demandSignal";
import { getProductById } from "@/server/data";

/**
 * Anonymous order feed for /console. Read-only, no body, no input.
 * Returns only the allowlisted event fields plus public catalogue names for those IDs.
 */
export async function GET(request: NextRequest) {
  const rl = await checkRateLimit(getClientIp(request), "feed");
  if (!rl.success) return rateLimitResponse(rl);

  const events = await getFeed(20);

  const productNames: Record<string, string> = {};
  for (const e of events) {
    for (const id of e.productIds) {
      if (!productNames[id]) {
        const p = getProductById(id);
        if (p) productNames[id] = p.productName;
      }
    }
  }

  return jsonResponse({ ok: true, events, productNames, source: demandSource() });
}
