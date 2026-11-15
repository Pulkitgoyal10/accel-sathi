import { type NextRequest } from "next/server";
import { z } from "zod";
import { validateRequest, jsonResponse } from "@/server/routeHandler";
import { getGstinRecord, getCityTier } from "@/server/data";
import { isValidGstin, maskGstin, nearMatchCandidates } from "@/domain/gstin";
import { logSafe } from "@/server/logSafe";

const GstinLookupSchema = z.object({
  gstin: z.string().min(1).max(25),
});

export async function POST(request: NextRequest) {
  const start = Date.now();
  const validation = await validateRequest(request, GstinLookupSchema, "lookups");
  if (!validation.ok) {
    return validation.response;
  }

  const { gstin } = validation.data;
  const cleanGstin = gstin.trim().toUpperCase();

  // If format and checksum are valid, check registry
  if (isValidGstin(cleanGstin)) {
    const record = getGstinRecord(cleanGstin);
    if (record) {
      logSafe.request("POST", "/api/lookup/gstin", 200, Date.now() - start);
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
  }

  // Check for 1-character typo near-match
  const nearMatches = nearMatchCandidates(cleanGstin, (cand) => getGstinRecord(cand));
  if (nearMatches.length > 0) {
    const best = nearMatches[0];
    logSafe.request("POST", "/api/lookup/gstin", 200, Date.now() - start);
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

  // Uniform timing padding for invalid, unknown, or blocked GSTINs
  await new Promise((resolve) => setTimeout(resolve, 50));

  logSafe.request("POST", "/api/lookup/gstin", 200, Date.now() - start);
  return jsonResponse({
    ok: false,
    code: "NOT_VERIFIED",
  });
}
