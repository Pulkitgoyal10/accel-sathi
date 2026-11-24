import { type NextRequest, type NextResponse } from "next/server";
import { UdyamLookupSchema } from "@/server/schemas";
import { validateRequest, jsonResponse } from "@/server/routeHandler";
import { getUdyamRecord } from "@/server/data";
import { isValidUdyam, maskUdyam, nearMatchUdyam } from "@/domain/udyam";
import { logSafe } from "@/server/logSafe";
import { withLookupTiming } from "@/server/lookupTiming";

const NOT_VERIFIED = { ok: false, code: "NOT_VERIFIED" } as const;

async function lookup(request: NextRequest): Promise<NextResponse> {
  const validation = await validateRequest(request, UdyamLookupSchema, "lookups");
  if (!validation.ok) {
    return validation.response;
  }

  const { udyam } = validation.data;
  const cleanUdyam = udyam.trim().toUpperCase();

  // Format valid: one exact registry lookup, no neighbour probing (R-4). Udyam numbers have
  // no checksum, so a format-valid unknown number can't be told apart from a typo; probing
  // its neighbours would only turn one request into many registry checks.
  if (isValidUdyam(cleanUdyam)) {
    const record = getUdyamRecord(cleanUdyam);
    if (!record) return jsonResponse(NOT_VERIFIED);
    return jsonResponse({
      ok: true,
      enterpriseName: record.enterpriseName,
      enterpriseType: record.enterpriseType,
      majorActivity: record.majorActivity,
      city: record.city,
      state: record.state,
      masked: maskUdyam(cleanUdyam),
    });
  }

  // Format failed (for example a letter O for a zero): offer a 1-character near-match.
  const nearMatches = nearMatchUdyam(cleanUdyam, (cand) => getUdyamRecord(cand));
  if (nearMatches.length > 0) {
    const best = nearMatches[0];
    return jsonResponse({
      ok: false,
      code: "DID_YOU_MEAN",
      suggestion: {
        enterpriseName: best.enterpriseName,
        city: best.city,
        masked: best.udyamMasked,
      },
    });
  }

  return jsonResponse(NOT_VERIFIED);
}

export async function POST(request: NextRequest) {
  // Every branch but a 429 is padded to the same floor from request start (R-3).
  const { response, start } = await withLookupTiming(() => lookup(request));
  logSafe.request("POST", "/api/lookup/udyam", response.status, Math.round(performance.now() - start));
  return response;
}
