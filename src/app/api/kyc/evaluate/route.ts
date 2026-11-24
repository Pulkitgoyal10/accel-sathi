import "server-only";

import { NextRequest } from "next/server";
import { z } from "zod";
import { validateRequest, jsonResponse } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";
import { getSpecimenKycData, getGstinRecord, getUdyamRecord } from "@/server/data";
import { evaluateKyc } from "@/domain/kyc";
import { kycOutcomes, logDecision, TRACE_HEADER } from "@/server/decisionTrace";

const evaluateSchema = z.object({
  applicantId: z.string().regex(/^K(0[1-9]|1[0-2])$/i, "Applicant ID must be K01 to K12"),
  bundleNeedsUdyam: z.boolean().optional().default(false),
});

export async function POST(req: NextRequest) {
  const start = Date.now();
  const validation = await validateRequest(req, evaluateSchema, "writes");
  if (!validation.ok) {
    return validation.response;
  }

  const applicantId = validation.data.applicantId.toUpperCase();
  const specimen = getSpecimenKycData(applicantId);
  if (!specimen) {
    return jsonResponse(
      { ok: false, error: "Specimen applicant not found" },
      404
    );
  }

  try {
    const result = evaluateKyc(
      specimen.documents,
      {
        lookupGstin: getGstinRecord,
        lookupUdyam: getUdyamRecord,
      },
      {
        bundleNeedsUdyam: validation.data.bundleNeedsUdyam,
      }
    );

    logSafe.info("KYC specimen evaluated", {
      applicantId,
      overallStatus: result.overallStatus,
      statusPill: result.statusPill,
    });

    logSafe.request("POST", "/api/kyc/evaluate", 200, Date.now() - start);
    logDecision(validation.traceId, "/api/kyc/evaluate", kycOutcomes(result));

    return jsonResponse({
      ok: true,
      traceId: validation.traceId,
      applicantId,
      tradeName: specimen.tradeName,
      documents: {
        gst_certificate: specimen.documents.gst_certificate?.present
          ? `/api/specimen/${applicantId}/gst_certificate`
          : null,
        udyam_certificate: specimen.documents.udyam_certificate?.present
          ? `/api/specimen/${applicantId}/udyam_certificate`
          : null,
        signatory_id: specimen.documents.signatory_id?.present
          ? `/api/specimen/${applicantId}/signatory_id`
          : null,
        address_proof: specimen.documents.address_proof?.present
          ? `/api/specimen/${applicantId}/address_proof`
          : null,
      },
      ...result,
    }, 200, { [TRACE_HEADER]: validation.traceId });
  } catch (err: unknown) {
    logSafe.error("Error evaluating KYC specimen", {
      message: err instanceof Error ? err.message : String(err),
    });
    return jsonResponse(
      { ok: false, error: "An unexpected error occurred during KYC evaluation." },
      500
    );
  }
}
