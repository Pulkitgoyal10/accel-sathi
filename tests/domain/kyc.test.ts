import { describe, it, expect } from "vitest";
import {
  evaluateKyc,
  namesMatchTolerant,
  maskSignatoryId,
  DEMO_BASELINE_DATE,
  type SpecimenApplicantRecord,
  type KycExtractedDocData
} from "../../src/domain/kyc";
import type { GstinRegistryRecord, UdyamRegistryRecord } from "../../src/server/data";
import kycExtracted from "../../src/server/data/kyc_extracted.json";
import gstinRegistry from "../../src/server/data/gstin_registry.json";
import udyamRegistry from "../../src/server/data/udyam_registry.json";

// Typecast registries for testing without 'any'
const typedExtracted = kycExtracted as unknown as Record<string, SpecimenApplicantRecord>;
const rawGstin = gstinRegistry as unknown as GstinRegistryRecord[];
const rawUdyam = udyamRegistry as unknown as UdyamRegistryRecord[];

const gstinMap = new Map<string, GstinRegistryRecord>(
  rawGstin.map((g) => [g.gstin, g])
);

const udyamMap = new Map<string, UdyamRegistryRecord>(
  rawUdyam.map((u) => [u.udyamNumber, u])
);

const testHelpers = {
  lookupGstin: (gstin: string) => gstinMap.get(gstin) ?? null,
  lookupUdyam: (udyam: string) => udyamMap.get(udyam) ?? null
};

function getApplicantDocs(id: string): KycExtractedDocData {
  return typedExtracted[id].documents;
}

describe("Smart KYC Domain Rules (Phase P7)", () => {
  it("K01 yields cancelled GSTIN plus blank Udyam and shows 15 GST-free products remain", () => {
    const k01Data = getApplicantDocs("K01");
    const result = evaluateKyc(k01Data, testHelpers);

    expect(result.overallStatus).toBe("Blocked for GST products");
    expect(result.statusPill).toBe("Failed");
    expect(result.gstFreeProductsEligible).toBe(true);

    const gstCheck = result.documentChecks.find(c => c.docType === "gst_certificate");
    expect(gstCheck).toBeDefined();
    expect(gstCheck?.ruleId).toBe("KYC_GSTIN_REGISTRY");
    expect(gstCheck?.status).toBe("Failed");
    expect(gstCheck?.reason.en).toContain("Cancelled");

    const udyamCheck = result.documentChecks.find(c => c.docType === "udyam_certificate");
    expect(udyamCheck).toBeDefined();
    expect(udyamCheck?.status).toBe("Incomplete");
    expect(udyamCheck?.ruleId).toBe("KYC_UDYAM_FORMAT_REGISTRY");
  });

  it("K02 catches GSTIN checksum failure / typo ('0' vs 'O') on rotated scan", () => {
    const k02Data = getApplicantDocs("K02");
    const result = evaluateKyc(k02Data, testHelpers);

    expect(result.overallStatus).toBe("Needs your action");
    const gstCheck = result.documentChecks.find(c => c.docType === "gst_certificate");
    expect(gstCheck?.status).toBe("Failed");
    expect(gstCheck?.ruleId).toBe("KYC_GSTIN_REGISTRY");
    expect(gstCheck?.reason.en).toContain("invalid");
  });

  it("K03 passes all checks with Verified status (Golden Path)", () => {
    const k03Data = getApplicantDocs("K03");
    const result = evaluateKyc(k03Data, testHelpers);

    expect(result.overallStatus).toBe("Verified");
    expect(result.statusPill).toBe("Valid");
    expect(result.documentChecks.every(c => c.status === "Valid")).toBe(true);
  });

  it("K04 routes to Human review due to blurry scan and low OCR confidence (< 0.60)", () => {
    const k04Data = getApplicantDocs("K04");
    const result = evaluateKyc(k04Data, testHelpers);

    expect(result.overallStatus).toBe("Human review");
    expect(result.statusPill).toBe("Human review");
    const gstCheck = result.documentChecks.find(c => c.docType === "gst_certificate");
    expect(gstCheck?.status).toBe("Human review");
    expect(gstCheck?.reason.en).toContain("blurred");
  });

  it("K05 yields Incomplete when bundle requires Udyam, but passes if Udyam not needed", () => {
    const k05Data = getApplicantDocs("K05");

    // When bundle requires Udyam
    const resultWithUdyam = evaluateKyc(k05Data, testHelpers, { bundleNeedsUdyam: true });
    expect(resultWithUdyam.overallStatus).toBe("Incomplete");
    const udyamCheck = resultWithUdyam.documentChecks.find(c => c.docType === "udyam_certificate");
    expect(udyamCheck?.status).toBe("Incomplete");

    // When bundle does not require Udyam
    const resultNoUdyam = evaluateKyc(k05Data, testHelpers, { bundleNeedsUdyam: false });
    expect(resultNoUdyam.overallStatus).toBe("Verified");
  });

  it("K06 detects invalid GSTIN checksum and missing registry record", () => {
    const k06Data = getApplicantDocs("K06");
    const result = evaluateKyc(k06Data, testHelpers);

    expect(result.overallStatus).toBe("Needs your action");
    const gstCheck = result.documentChecks.find(c => c.docType === "gst_certificate");
    expect(gstCheck?.status).toBe("Failed");
    expect(gstCheck?.ruleId).toBe("KYC_GSTIN_REGISTRY");
  });

  it("K07 routes name mismatch to Human review and NEVER to Failed", () => {
    const k07Data = getApplicantDocs("K07");
    const result = evaluateKyc(k07Data, testHelpers);

    expect(result.overallStatus).toBe("Human review");
    expect(result.statusPill).toBe("Human review");
    const gstCheck = result.documentChecks.find(c => c.docType === "gst_certificate");
    expect(gstCheck?.status).toBe("Human review");
    expect(gstCheck?.status).not.toBe("Failed");
  });

  it("K08 passes all checks with Verified status", () => {
    const k08Data = getApplicantDocs("K08");
    const result = evaluateKyc(k08Data, testHelpers);

    expect(result.overallStatus).toBe("Verified");
    expect(result.statusPill).toBe("Valid");
  });

  it("K09 passes all checks with Verified status", () => {
    const k09Data = getApplicantDocs("K09");
    const result = evaluateKyc(k09Data, testHelpers);

    expect(result.overallStatus).toBe("Verified");
    expect(result.statusPill).toBe("Valid");
  });

  it("K10 passes all checks with Verified status", () => {
    const k10Data = getApplicantDocs("K10");
    const result = evaluateKyc(k10Data, testHelpers);

    expect(result.overallStatus).toBe("Verified");
    expect(result.statusPill).toBe("Valid");
  });

  it("K11 fails address freshness check due to stale utility bill (> 90 days)", () => {
    const k11Data = getApplicantDocs("K11");
    const result = evaluateKyc(k11Data, testHelpers, { today: DEMO_BASELINE_DATE });

    expect(result.overallStatus).toBe("Needs your action");
    const addrCheck = result.documentChecks.find(c => c.docType === "address_proof");
    expect(addrCheck?.status).toBe("Failed");
    expect(addrCheck?.ruleId).toBe("KYC_ADDRESS_FRESH");
    expect(addrCheck?.reason.en).toContain("90-day");
  });

  it("K12 passes all checks with Verified status", () => {
    const k12Data = getApplicantDocs("K12");
    const result = evaluateKyc(k12Data, testHelpers);

    expect(result.overallStatus).toBe("Verified");
    expect(result.statusPill).toBe("Valid");
  });

  it("Masked output contains no unmasked full ID numbers across all applicants", () => {
    const applicantIds = ["K01", "K02", "K03", "K04", "K05", "K06", "K07", "K08", "K09", "K10", "K11", "K12"];
    for (const applicantId of applicantIds) {
      const applicant = getApplicantDocs(applicantId);
      const result = evaluateKyc(applicant, testHelpers);

      for (const check of result.documentChecks) {
        if (check.docType === "signatory_id") {
          // Should only expose last 4
          expect(check.maskedValue).toMatch(/••••/);
          expect(check.maskedValue).not.toMatch(/SYN-ID-\d{6}/);
        }
        if (check.docType === "gst_certificate" && check.maskedValue.includes("•")) {
          // GSTIN masked to first 2 + 9 bullets + last 4
          expect(check.maskedValue).toMatch(/^[0-9]{2}•••••••••[0-9A-Z]{4}$/);
        }
      }
    }
  });

  it("Name tolerance helper matches similar names and identifies discrepancies", () => {
    expect(namesMatchTolerant("Ganesh Woodcraft", "Ganesh Woodcraft")).toBe(true);
    expect(namesMatchTolerant("Ganesh Woodcraft LLP", "Ganesh Woodcraft")).toBe(true);
    expect(namesMatchTolerant("Joseph Singh (Prop. Ganesh Woodcraft)", "Ganesh Woodcraft")).toBe(true);
    expect(namesMatchTolerant("Shri Physio Clinic", "Neelgiri Physio Clinic")).toBe(false);
  });

  it("ID masking helper masks to last 4 only", () => {
    expect(maskSignatoryId("SYN-ID-346190")).toBe("••••••6190");
    expect(maskSignatoryId("1234")).toBe("••••1234");
  });
});
