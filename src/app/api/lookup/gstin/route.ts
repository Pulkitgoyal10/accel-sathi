import { type NextRequest, type NextResponse } from "next/server";
import { GstinLookupSchema } from "@/server/schemas";
import { validateRequest, jsonResponse } from "@/server/routeHandler";
import { getGstinRecord, getCityTier } from "@/server/data";
import { isValidGstin, maskGstin, nearMatchCandidates } from "@/domain/gstin";
import { logSafe } from "@/server/logSafe";
import { withLookupTiming } from "@/server/lookupTiming";

const NOT_VERIFIED = { ok: false, code: "NOT_VERIFIED" } as const;

async function lookup(request: NextRequest): Promise<NextResponse> {
  const validation = await validateRequest(request, GstinLookupSchema, "lookups");
  if (!validation.ok) {
    return validation.response;
  }

  const { gstin } = validation.data;
  const cleanGstin = gstin.trim().toUpperCase();

  // Format and checksum valid: one exact registry lookup, nothing else. A checksum-valid
  // unknown GSTIN is NOT_VERIFIED without probing its neighbours (R-4): a near-match is
  // only a typo hint, and a valid checksum means there is no typo to explain.
  if (isValidGstin(cleanGstin)) {
    const record = getGstinRecord(cleanGstin);
    if (!record) return jsonResponse(NOT_VERIFIED);
    return jsonResponse({
      ok: true,
      status: record.status,
      tradeName: record.tradeName, // TRADE name only, never legal/proprietor name
      city: record.city,
      state: record.state,
      tier: getCityTier(record.city),
      constitution: record.constitution,
      masked: maskGstin(cleanGstin),
    });
  }

  // Format or checksum failed: offer a 1-character typo near-match (masked + trade name + city).
  const nearMatches = nearMatchCandidates(cleanGstin, (cand) => getGstinRecord(cand));
  if (nearMatches.length > 0) {
    const best = nearMatches[0];
    return jsonResponse({
      ok: false,
      code: "DID_YOU_MEAN",
      suggestion: {
        tradeName: best.tradeName,
        city: best.city,
        masked: best.gstinMasked,
      },
    });
  }

  return jsonResponse(NOT_VERIFIED);
}

export async function POST(request: NextRequest) {
  // Every branch but a 429 is padded to the same floor from request start (R-3).
  const { response, start } = await withLookupTiming(() => lookup(request));
  logSafe.request("POST", "/api/lookup/gstin", response.status, Math.round(performance.now() - start));
  return response;
}
