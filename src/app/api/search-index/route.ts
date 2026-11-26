import "server-only";

import { type NextRequest } from "next/server";
import { searchIndexSchema } from "@/lib/searchIndexContract";
import { getCatalogue } from "@/server/data";
import { logSafe } from "@/server/logSafe";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/server/ratelimit";
import { jsonResponse } from "@/server/routeHandler";
import { SearchIndexQuerySchema } from "@/server/schemas";
import { buildSearchData } from "@/server/searchIndex";

/** Public product names, highlights and questions for the search palette. Read only; no prices. */
export async function GET(request: NextRequest) {
  const rl = await checkRateLimit(getClientIp(request), "feed");
  if (!rl.success) return rateLimitResponse(rl);

  const query = SearchIndexQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!query.success) {
    return jsonResponse({ ok: false, code: "VALIDATION_FAILED", message: "Input validation failed." }, 400);
  }

  const out = searchIndexSchema.safeParse(await buildSearchData(getCatalogue(), query.data.lang));
  if (!out.success) {
    logSafe.error("search-index: response failed its own schema");
    return jsonResponse({ ok: false, code: "INTERNAL_ERROR", message: "Search is not available right now." }, 500);
  }
  return jsonResponse(out.data);
}
