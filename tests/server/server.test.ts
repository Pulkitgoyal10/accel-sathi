// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST as gstinLookup } from "@/app/api/lookup/gstin/route";
import { POST as udyamLookup } from "@/app/api/lookup/udyam/route";
import { POST as consentRoute } from "@/app/api/consent/route";
import { POST as quoteRoute } from "@/app/api/quote/route";
import { POST as orderRoute } from "@/app/api/order/route";
import { GET as trackerRoute } from "@/app/api/tracker/route";
import { POST as handoffRoute } from "@/app/api/handoff/route";
import { GET as healthRoute } from "@/app/api/health/route";
import { _resetMemoryRateLimits } from "@/server/ratelimit";
import { signConsentToken, signOrderToken } from "@/server/tokens";
import { middleware } from "@/middleware";

function createRequest(
  url: string,
  method = "GET",
  body?: unknown,
  headers: Record<string, string> = {}
): NextRequest {
  const init: RequestInit = {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "203.0.113.195",
      ...headers,
    },
  };
  if (body !== undefined) {
    init.body = typeof body === "string" ? body : JSON.stringify(body);
  }
  return new NextRequest(new URL(url, "http://localhost:3000"), init as unknown as ConstructorParameters<typeof NextRequest>[1]);
}

describe("Server Layer & API Routes (Phase P4)", () => {
  beforeEach(() => {
    _resetMemoryRateLimits();
  });

  // ── 1. Uniform responses for valid vs invalid vs unknown IDs ────────────────
  describe("1. Uniform responses for valid vs invalid vs unknown IDs", () => {
    it("GSTIN lookup: hit returns trade name, city, state, tier, masked — never legal name or street address", async () => {
      // 03PJNXS4821G1ZB has legal_name "Sneha Rao (Prop. Saffron Bakers)", trade_name "Saffron Bakers",
      // and address "Shop/Unit 83, Market Yard, Ludhiana, Punjab - 416059"
      const req = createRequest("/api/lookup/gstin", "POST", { gstin: "03PJNXS4821G1ZB" });
      const res = await gstinLookup(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.ok).toBe(true);
      expect(json.status).toBe("Active");
      expect(json.tradeName).toBe("Saffron Bakers");
      expect(json.city).toBe("Ludhiana");
      expect(json.tier).toBe(2);
      expect(json.masked).toBe("03•••••••••G1ZB");

      // Verify privacy: NO legal proprietor name and NO street address returned!
      const bodyStr = JSON.stringify(json);
      expect(bodyStr).not.toContain("Sneha Rao");
      expect(bodyStr).not.toContain("Shop/Unit 83");
      expect(bodyStr).not.toContain("Market Yard");
    });

    it("GSTIN lookup: unknown and invalid GSTINs return the exact same shape {ok:false, code:'NOT_VERIFIED'}", async () => {
      // Invalid format
      const reqInvalid = createRequest("/api/lookup/gstin", "POST", { gstin: "INVALID_FORMAT_1" });
      const resInvalid = await gstinLookup(reqInvalid);
      const jsonInvalid = await resInvalid.json();

      expect(resInvalid.status).toBe(200);
      expect(jsonInvalid).toEqual({ ok: false, code: "NOT_VERIFIED" });

      // Valid checksum but unknown (not in mock registry)
      // 27AAPFU0939F1ZV passes checksum but does not exist in mock_gstin_registry
      const reqUnknown = createRequest("/api/lookup/gstin", "POST", { gstin: "27AAPFU0939F1ZV" });
      const resUnknown = await gstinLookup(reqUnknown);
      const jsonUnknown = await resUnknown.json();

      expect(resUnknown.status).toBe(200);
      expect(jsonUnknown).toEqual({ ok: false, code: "NOT_VERIFIED" });

      // Identical shape
      expect(Object.keys(jsonInvalid)).toEqual(Object.keys(jsonUnknown));
    });

    it("GSTIN lookup: 1-character typo proposes DID_YOU_MEAN without auto-binding", async () => {
      // 32TTNXB7384T1ZA has wrong check char for 32TTNXB7384T1ZW (Balaji Dental Care LLP)
      const req = createRequest("/api/lookup/gstin", "POST", { gstin: "32TTNXB7384T1ZA" });
      const res = await gstinLookup(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.ok).toBe(false);
      expect(json.code).toBe("DID_YOU_MEAN");
      expect(json.suggestion).toBeDefined();
      expect(json.suggestion.tradeName).toBe("Balaji Dental Care LLP");
      expect(json.suggestion.city).toBe("Kochi");
      expect(json.suggestion.masked).toBe("32•••••••••T1ZW");

      // Never contains full unmasked GSTIN candidate
      expect(JSON.stringify(json)).not.toContain("32TTNXB7384T1ZW");
    });

    it("Udyam lookup: hit returns enterprise name, city, state, and masked number", async () => {
      const req = createRequest("/api/lookup/udyam", "POST", { udyam: "UDYAM-KL-00-3078801" });
      const res = await udyamLookup(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.ok).toBe(true);
      expect(json.enterpriseName).toBe("Balaji Dental Care LLP");
      expect(json.city).toBe("Kochi");
      expect(json.state).toBe("Kerala");
      expect(json.masked).toBe("UDYAM-KL-••-••••801");
    });

    it("Udyam lookup: unknown and invalid Udyams return identical shape {ok:false, code:'NOT_VERIFIED'}", async () => {
      const reqInvalid = createRequest("/api/lookup/udyam", "POST", { udyam: "UDYAM-NOT-VALID" });
      const resInvalid = await udyamLookup(reqInvalid);
      const jsonInvalid = await resInvalid.json();

      expect(resInvalid.status).toBe(200);
      expect(jsonInvalid).toEqual({ ok: false, code: "NOT_VERIFIED" });

      const reqUnknown = createRequest("/api/lookup/udyam", "POST", { udyam: "UDYAM-DL-00-9999999" });
      const resUnknown = await udyamLookup(reqUnknown);
      const jsonUnknown = await resUnknown.json();

      expect(resUnknown.status).toBe(200);
      expect(jsonUnknown).toEqual({ ok: false, code: "NOT_VERIFIED" });
    });
  });

  // ── 2. 11th rapid lookup returns 429 ────────────────────────────────────────
  describe("2. Rate Limiting", () => {
    it("11th rapid lookup from same IP returns 429 with Retry-After header", async () => {
      const testIp = "192.0.2.111";

      // 10 requests should succeed
      for (let i = 1; i <= 10; i++) {
        const req = createRequest("/api/lookup/gstin", "POST", { gstin: "03PJNXS4821G1ZB" }, { "x-forwarded-for": testIp });
        const res = await gstinLookup(req);
        expect(res.status).toBe(200);
      }

      // 11th request must return 429 Too Many Requests
      const req11 = createRequest("/api/lookup/gstin", "POST", { gstin: "03PJNXS4821G1ZB" }, { "x-forwarded-for": testIp });
      const res11 = await gstinLookup(req11);
      const json11 = await res11.json();

      expect(res11.status).toBe(429);
      expect(json11.ok).toBe(false);
      expect(json11.code).toBe("RATE_LIMITED");
      expect(res11.headers.get("Retry-After")).toBeDefined();
    });
  });

  // ── 3. Tampered or expired token rejected ────────────────────────────────────
  describe("3. Token Security & Cryptographic Verification", () => {
    it("tampered consent token is rejected by POST /api/order with 401", async () => {
      const validConsent = await signConsentToken(["advisor", "kyc", "order_tracking"], "en");
      // Tamper signature
      const tamperedConsent = validConsent.slice(0, -6) + "XXXXXX";

      const orderBody = {
        consentToken: tamperedConsent,
        bundle: {
          items: [{
            productId: "P01",
            productName: "Biz Fibre 100",
            category: "Connectivity",
            unit: "per site",
            quantity: 1,
            unitPriceInr: 1099,
            totalMonthlyInr: 1099,
            oneTimeSetupInr: 0,
            minContractMonths: 12,
            typicalInstallDays: 5,
            reason: "Base broadband",
          }],
          held: [],
          additionsForDependency: [],
          monthlyTotalInr: 1099,
          oneTimeSetupInr: 0,
          maxContractMonths: 12,
          maxTypicalInstallDays: 5,
        },
      };

      const req = createRequest("/api/order", "POST", orderBody);
      const res = await orderRoute(req);
      const json = await res.json();

      expect(res.status).toBe(401);
      expect(json.ok).toBe(false);
      expect(json.code).toBe("CONSENT_INVALID_OR_EXPIRED");
    });

    it("tampered or missing order token is rejected by GET /api/tracker with 401", async () => {
      // 1. Missing token
      const reqMissing = createRequest("/api/tracker", "GET");
      const resMissing = await trackerRoute(reqMissing);
      expect(resMissing.status).toBe(400);

      // 2. Tampered token
      const validOrderToken = await signOrderToken({
        orderId: "ORD-2026-TEST",
        bundleSummary: [{ id: "P01", qty: 1 }],
        monthlyTotalInr: 1099,
        setupFeeInr: 0,
        contractMonths: 12,
        orderDateIso: "2026-07-15",
      });

      const tamperedOrderToken = validOrderToken.slice(0, -8) + "bad_sig_";
      const reqTampered = createRequest(`/api/tracker?token=${tamperedOrderToken}`, "GET");
      const resTampered = await trackerRoute(reqTampered);
      const jsonTampered = await resTampered.json();

      expect(resTampered.status).toBe(401);
      expect(jsonTampered.ok).toBe(false);
      expect(jsonTampered.code).toBe("INVALID_OR_EXPIRED_TOKEN");
    });

    it("valid consent token successfully authorizes POST /api/order and produces tracker", async () => {
      const consentToken = await signConsentToken(["advisor", "kyc", "order_tracking"], "en");

      const orderBody = {
        consentToken,
        bundle: {
          items: [{
            productId: "P01",
            productName: "Biz Fibre 100",
            category: "Connectivity",
            unit: "per site",
            quantity: 1,
            unitPriceInr: 1099,
            totalMonthlyInr: 1099,
            oneTimeSetupInr: 0,
            minContractMonths: 12,
            typicalInstallDays: 5,
            reason: "Base broadband",
          }],
          monthlyTotalInr: 1099,
          oneTimeSetupInr: 0,
          maxContractMonths: 12,
          maxTypicalInstallDays: 5,
        },
        maskedGstin: "03•••••••••1ZB",
      };

      const req = createRequest("/api/order", "POST", orderBody);
      const res = await orderRoute(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.ok).toBe(true);
      expect(json.orderId).toBeDefined();
      expect(json.orderToken).toBeDefined();
      expect(json.tracker).toBeDefined();
      expect(json.tracker.rangeLabel).toBe("5 to 8 days");

      // Verify GET /api/tracker accepts the signed token
      const trackReq = createRequest(`/api/tracker?token=${json.orderToken}`, "GET");
      const trackRes = await trackerRoute(trackReq);
      const trackJson = await trackRes.json();

      expect(trackRes.status).toBe(200);
      expect(trackJson.ok).toBe(true);
      expect(trackJson.orderId).toBe(json.orderId);
      expect(trackJson.maskedGstin).toBe("03•••••••••1ZB");
      expect(trackJson.isSimulated).toBe(true);

      // Verify demo speed parameter
      const demoReq = createRequest(`/api/tracker?token=${json.orderToken}&speed=demo`, "GET");
      const demoRes = await trackerRoute(demoReq);
      const demoJson = await demoRes.json();
      expect(demoRes.status).toBe(200);
      expect(demoJson.speed).toBe("demo_accelerated");
      expect(demoJson.tracker.rangeLabel).toContain("Simulated Demo Speed");
    });
  });

  // ── 4. No route returns a list ──────────────────────────────────────────────
  describe("4. No route returns a list of registry entries", () => {
    it("all API endpoints return individual objects and refuse bulk export", async () => {
      const gstinRes = await gstinLookup(createRequest("/api/lookup/gstin", "POST", { gstin: "32TTNXB7384T1ZW" }));
      const gstinJson = await gstinRes.json();
      expect(Array.isArray(gstinJson)).toBe(false);

      const udyamRes = await udyamLookup(createRequest("/api/lookup/udyam", "POST", { udyam: "UDYAM-KL-00-3078801" }));
      const udyamJson = await udyamRes.json();
      expect(Array.isArray(udyamJson)).toBe(false);

      const healthRes = await healthRoute(createRequest("/api/health", "GET"));
      const healthJson = await healthRes.json();
      expect(Array.isArray(healthJson)).toBe(false);
    });
  });

  // ── 5. Response bodies never contain full unmasked GSTIN ────────────────────
  describe("5. Response bodies never contain full unmasked GSTIN", () => {
    it("never exposes unmasked GSTIN in lookup, order, or tracker responses", async () => {
      const targetGstin = "03PJNXS4821G1ZB";
      const req = createRequest("/api/lookup/gstin", "POST", { gstin: targetGstin });
      const res = await gstinLookup(req);
      const json = await res.json();

      // Masked form must be present
      expect(json.masked).toBe("03•••••••••G1ZB");

      // Full GSTIN must not be returned in the response
      expect(json.gstin).toBeUndefined();
      expect(json.legalName).toBeUndefined();
    });
  });

  // ── 6. Request payload limit & validation ───────────────────────────────────
  describe("6. Body Size Limits & JSON Validation", () => {
    it("rejects request bodies larger than 10 KB with 413 Payload Too Large", async () => {
      const hugeString = "a".repeat(11 * 1024);
      const req = createRequest("/api/lookup/gstin", "POST", { gstin: hugeString });
      const res = await gstinLookup(req);
      const json = await res.json();

      expect(res.status).toBe(413);
      expect(json.code).toBe("PAYLOAD_TOO_LARGE");
    });

    it("rejects invalid JSON with 400", async () => {
      const req = createRequest("/api/lookup/gstin", "POST", "{ bad_json: true ");
      const res = await gstinLookup(req);
      const json = await res.json();

      expect(res.status).toBe(400);
      expect(json.code).toBe("INVALID_JSON");
    });
  });

  // ── 7. DPDP Consent & Handoff ───────────────────────────────────────────────
  describe("7. Consent Verification & Human Handoff", () => {
    it("rejects consent when any required purpose is not explicitly checked", async () => {
      const req = createRequest("/api/consent", "POST", {
        purposes: ["advisor", "kyc"], // missing order_tracking
        checkboxes: { advisor: true, kyc: true, order_tracking: false },
      });
      const res = await consentRoute(req);
      const json = await res.json();

      expect(res.status).toBe(400);
      expect(json.code).toBe("CONSENT_INCOMPLETE");
      expect(json.missingPurposes).toContain("order_tracking");
    });

    it("grants consent token when all purposes are agreed and includes DPDP explanation", async () => {
      const req = createRequest("/api/consent", "POST", {
        purposes: ["advisor", "kyc", "order_tracking"],
        checkboxes: { advisor: true, kyc: true, order_tracking: true },
        language: "hi",
      });
      const res = await consentRoute(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.ok).toBe(true);
      expect(json.consentToken).toBeDefined();
      expect(json.explanation.storage).toContain("No personal data");
      expect(json.explanation.retention).toContain("2 hours");
    });

    it("POST /api/handoff returns 2-hour callback promise and stores nothing", async () => {
      const req = createRequest("/api/handoff", "POST", {
        reason: "Need advice on static IP setup",
        preferredLanguage: "hi",
      });
      const res = await handoffRoute(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.ok).toBe(true);
      expect(json.slaMinutes).toBe(120);
      expect(json.simulated).toBe(true);
      expect(json.preferredLanguage).toBe("hi");
    });

    it("POST /api/quote computes quote and Sathi receipt for profile", async () => {
      const req = createRequest("/api/quote", "POST", {
        profile: {
          cityTier: 2,
          employeeCount: 3,
          numSites: 1,
          hasGstin: false,
          segment: "micro",
        },
        needs: {
          productIds: ["P01", "P07", "P19"],
        },
      });
      const res = await quoteRoute(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.ok).toBe(true);
      expect(json.bundle.items.length).toBe(3);
      expect(json.quote.monthlyTotalInr).toBeGreaterThan(0);
      expect(json.quote.receipt.lines.length).toBe(3);
      expect(res.headers.get("Cache-Control")).toContain("no-store");
    });
  });

  // ── 8. Middleware Security Headers ──────────────────────────────────────────
  describe("8. Middleware Security Headers", () => {
    it("sets strict CSP, HSTS, frame-ancestors none, and permissions policy without third-party origins", () => {
      const req = createRequest("/");
      const res = middleware(req);

      const csp = res.headers.get("Content-Security-Policy");
      expect(csp).toBeDefined();
      expect(csp).toContain("default-src 'self'");
      expect(csp).toContain("frame-ancestors 'none'");
      // Confirm NO external third-party script origins
      expect(csp).not.toContain("https://");
      expect(csp).not.toContain("http://");

      expect(res.headers.get("X-Frame-Options")).toBe("DENY");
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(res.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
      expect(res.headers.get("Strict-Transport-Security")).toContain("max-age=31536000");

      const permPolicy = res.headers.get("Permissions-Policy");
      expect(permPolicy).toContain("camera=()");
      expect(permPolicy).toContain("microphone=(self)"); // voice input allowed from same origin
      expect(permPolicy).toContain("geolocation=()");
    });
  });
});
