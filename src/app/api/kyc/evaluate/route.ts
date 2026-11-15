import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/server/ratelimit";
import { logSafe } from "@/server/logSafe";
import { getSpecimenKycData, getGstinRecord, getUdyamRecord } from "@/server/data";
import { evaluateKyc } from "@/domain/kyc";

const evaluateSchema = z.object({
  applicantId: z.string().regex(/^K(0[1-9]|1[0-2])$/i, "Applicant ID must be K01 to K12"),
  bundleNeedsUdyam: z.boolean().optional().default(false)
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rateLimit = await checkRateLimit(ip, "writes");
  if (!rateLimit.success) {
    return new NextResponse(
      JSON.stringify({ ok: false, error: "Too many requests. Please retry later." }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(rateLimit.resetSeconds)
        }
      }
    );
  }

  try {
    const rawBody = await req.json();
    const parsed = evaluateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid request payload", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const applicantId = parsed.data.applicantId.toUpperCase();
    const specimen = getSpecimenKycData(applicantId);
    if (!specimen) {
      return NextResponse.json(
        { ok: false, error: "Specimen applicant not found" },
        { status: 404 }
      );
    }

    const result = evaluateKyc(
      specimen.documents,
      {
        lookupGstin: getGstinRecord,
        lookupUdyam: getUdyamRecord
      },
      {
        bundleNeedsUdyam: parsed.data.bundleNeedsUdyam
      }
    );

    logSafe.info("KYC specimen evaluated", {
      applicantId,
      overallStatus: result.overallStatus,
      statusPill: result.statusPill
    });

    return NextResponse.json({
      ok: true,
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
          : null
      },
      ...result
    });
  } catch (err: unknown) {
    logSafe.error("Error evaluating KYC specimen", {
      message: err instanceof Error ? err.message : String(err)
    });
    return NextResponse.json(
      { ok: false, error: "An unexpected error occurred during KYC evaluation." },
      { status: 500 }
    );
  }
}
