import { type NextRequest } from "next/server";
import { z } from "zod";
import { validateRequest, jsonResponse } from "@/server/routeHandler";
import { getUdyamRecord } from "@/server/data";
import { isValidUdyam, maskUdyam, nearMatchUdyam } from "@/domain/udyam";
import { logSafe } from "@/server/logSafe";

const UdyamLookupSchema = z.object({
  udyam: z.string().min(1).max(30),
});

export async function POST(request: NextRequest) {
  const start = Date.now();
  const validation = await validateRequest(request, UdyamLookupSchema, "lookups");
  if (!validation.ok) {
    return validation.response;
  }

  const { udyam } = validation.data;
  const cleanUdyam = udyam.trim().toUpperCase();

  if (isValidUdyam(cleanUdyam)) {
    const record = getUdyamRecord(cleanUdyam);
    if (record) {
      logSafe.request("POST", "/api/lookup/udyam", 200, Date.now() - start);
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
  }

  // Check for 1-character typo near-match
  const nearMatches = nearMatchUdyam(cleanUdyam, (cand) => getUdyamRecord(cand));
  if (nearMatches.length > 0) {
    const best = nearMatches[0];
    logSafe.request("POST", "/api/lookup/udyam", 200, Date.now() - start);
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

  // Uniform timing padding
  await new Promise((resolve) => setTimeout(resolve, 50));

  logSafe.request("POST", "/api/lookup/udyam", 200, Date.now() - start);
  return jsonResponse({
    ok: false,
    code: "NOT_VERIFIED",
  });
}
