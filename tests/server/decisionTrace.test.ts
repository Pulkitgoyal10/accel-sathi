// @vitest-environment node
import { describe, it, expect, vi, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { POST as quotePOST } from "../../src/app/api/quote/route";
import { POST as kycPOST } from "../../src/app/api/kyc/evaluate/route";
import { POST as advisorPOST } from "../../src/app/api/advisor/route";
import { logSafe } from "../../src/server/logSafe";

function req(url: string, body: unknown) {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `10.1.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` },
    body: JSON.stringify(body),
  });
}

const GSTIN_LIKE = /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function decisionLines(spy: ReturnType<typeof vi.spyOn>): string[] {
  return spy.mock.calls.map((c) => String(c[0])).filter((l) => l.startsWith("[DECISION]"));
}

afterEach(() => vi.restoreAllMocks());

describe("decision trace", () => {
  it("logSafe.decision writes only allowlisted fields, whatever the caller passes", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    logSafe.decision({
      traceId: "abc-123",
      route: "/api/x",
      outcomes: [
        {
          ruleId: "R_GSTIN",
          ruleVersion: "1.0.0",
          productId: "P01",
          decision: "excluded",
          // @ts-expect-error extra fields must be dropped at runtime
          gstin: "27AAPFU0939F1ZV",
          reason: "Acme Traders owner Rahul",
        },
      ],
    });
    const [line] = decisionLines(spy);
    expect(line).toBeDefined();
    expect(line).not.toMatch(GSTIN_LIKE);
    expect(line).not.toContain("Acme");
    expect(line).not.toContain("gstin");
    const parsed = JSON.parse(line.replace("[DECISION] ", ""));
    expect(Object.keys(parsed).sort()).toEqual(["outcomes", "route", "traceId"]);
    expect(Object.keys(parsed.outcomes[0]).sort()).toEqual(["decision", "productId", "ruleId", "ruleVersion"]);
  });

  it("logSafe.decision strips unsafe characters from values", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    logSafe.decision({
      traceId: "t",
      route: "/api/x",
      outcomes: [{ ruleId: "R_TIER", ruleVersion: "1.0.0", productId: "27AAPFU0939F1ZV Acme Traders", decision: "eligible" }],
    });
    const parsed = JSON.parse(decisionLines(spy)[0].replace("[DECISION] ", ""));
    expect(parsed.outcomes[0].productId).not.toContain(" ");
  });

  it("/api/quote returns a trace ID in header and body, and logs rule codes with no profile values", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    const res = await quotePOST(
      req("/api/quote", {
        profile: { cityTier: 2, employeeCount: 5, numSites: 1, hasGstin: true, gstinStatus: "Active", segment: "micro", city: "Ludhiana Secret City" },
        needs: { categories: ["Connectivity"] },
      })
    );
    const body = await res.json();
    expect(res.status).toBe(200);
    const header = res.headers.get("x-trace-id");
    expect(header).toMatch(UUID);
    expect(body.traceId).toBe(header);

    const lines = decisionLines(spy);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(header!);
    expect(lines[0]).toContain("R_TIER");
    expect(lines[0]).not.toMatch(GSTIN_LIKE);
    for (const forbidden of ["Ludhiana", "employeeCount", "hasGstin", "Active", "profile", "message", "reason"]) {
      expect(lines[0]).not.toContain(forbidden);
    }
  });

  it("/api/kyc/evaluate returns a trace ID and logs codes only (no names, no masked IDs)", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    const res = await kycPOST(req("/api/kyc/evaluate", { applicantId: "K01" }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(res.headers.get("x-trace-id")).toBe(body.traceId);

    const lines = decisionLines(spy);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("KYC_");
    expect(lines[0]).not.toContain(body.tradeName);
    expect(lines[0]).not.toContain("K01");
    expect(lines[0]).not.toMatch(GSTIN_LIKE);
    expect(lines[0]).not.toContain("••");
  });

  it("/api/advisor returns a trace ID and logs a decision line", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    const res = await advisorPOST(
      req("/api/advisor", { answers: { businessType: "micro", employees: 5, sites: 1, needs: ["Connectivity"] }, language: "en" })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(res.headers.get("x-trace-id")).toMatch(UUID);
    expect(body.traceId).toBe(res.headers.get("x-trace-id"));
    expect(decisionLines(spy)).toHaveLength(1);
  });

  it("each request gets a different trace ID", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const a = await quotePOST(req("/api/quote", { profile: { cityTier: 2 } }));
    const b = await quotePOST(req("/api/quote", { profile: { cityTier: 2 } }));
    expect(a.headers.get("x-trace-id")).not.toBe(b.headers.get("x-trace-id"));
  });
});
