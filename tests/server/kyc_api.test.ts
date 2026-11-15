import { describe, it, expect } from "vitest";
import { GET } from "../../src/app/api/specimen/[id]/[doc]/route";
import { POST } from "../../src/app/api/kyc/evaluate/route";
import { NextRequest } from "next/server";

describe("KYC Specimen & Evaluation API Routes (Phase P7)", () => {
  it("GET /api/specimen/[id]/[doc] serves valid specimen image with no-store cache control", async () => {
    const req = new NextRequest("http://localhost:3000/api/specimen/K01/gst_certificate");
    const res = await GET(req, {
      params: Promise.resolve({ id: "K01", doc: "gst_certificate" })
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("GET /api/specimen/[id]/[doc] returns 404 for missing specimen document (K05 udyam)", async () => {
    const req = new NextRequest("http://localhost:3000/api/specimen/K05/udyam_certificate");
    const res = await GET(req, {
      params: Promise.resolve({ id: "K05", doc: "udyam_certificate" })
    });

    expect(res.status).toBe(404);
  });

  it("GET /api/specimen/[id]/[doc] returns 404 for invalid applicant ID or invalid doc type", async () => {
    const req1 = new NextRequest("http://localhost:3000/api/specimen/K99/gst_certificate");
    const res1 = await GET(req1, {
      params: Promise.resolve({ id: "K99", doc: "gst_certificate" })
    });
    expect(res1.status).toBe(404);

    const req2 = new NextRequest("http://localhost:3000/api/specimen/K01/passbook");
    const res2 = await GET(req2, {
      params: Promise.resolve({ id: "K01", doc: "passbook" })
    });
    expect(res2.status).toBe(404);
  });

  it("POST /api/kyc/evaluate evaluates K01 and returns Blocked for GST products with document paths", async () => {
    const req = new NextRequest("http://localhost:3000/api/kyc/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicantId: "K01" })
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.applicantId).toBe("K01");
    expect(data.overallStatus).toBe("Blocked for GST products");
    expect(data.statusPill).toBe("Failed");
    expect(data.documents.gst_certificate).toBe("/api/specimen/K01/gst_certificate");
    expect(data.gstFreeProductsEligible).toBe(true);
  });

  it("POST /api/kyc/evaluate evaluates K03 and returns Verified status", async () => {
    const req = new NextRequest("http://localhost:3000/api/kyc/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicantId: "K03" })
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.applicantId).toBe("K03");
    expect(data.overallStatus).toBe("Verified");
    expect(data.statusPill).toBe("Valid");
  });

  it("POST /api/kyc/evaluate rejects invalid applicant IDs with 400", async () => {
    const req = new NextRequest("http://localhost:3000/api/kyc/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicantId: "INVALID" })
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.ok).toBe(false);
  });
});
