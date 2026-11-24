// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { decodeJwt } from "jose";
import { POST as consentRoute } from "@/app/api/consent/route";
import { POST as quoteRoute } from "@/app/api/quote/route";
import { POST as advisorRoute } from "@/app/api/advisor/route";
import { POST as orderRoute } from "@/app/api/order/route";
import { GET as trackerRoute } from "@/app/api/tracker/route";
import { verifyConsentToken, verifyOrderToken, verifyQuoteToken } from "@/server/tokens";
import { _resetMemoryRateLimits } from "@/server/ratelimit";
import { _resetIdempotencyMemory } from "@/server/idempotency";
import { _resetDemandMemory } from "@/server/demandSignal";
import { YEARLY_DISCOUNT_PERCENT } from "@/domain/quote";

// Lets one test move a catalogue price after a quote was signed (stale-catalogue case).
const catalogueStub = vi.hoisted(() => ({ bumpProductId: null as string | null }));
vi.mock("@/server/data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/data")>();
  return {
    ...actual,
    getProductById: (id: string) => {
      const p = actual.getProductById(id);
      if (!p || id !== catalogueStub.bumpProductId) return p;
      return { ...p, priceMinInrPerMonth: p.priceMinInrPerMonth + 100, priceMaxInrPerMonth: p.priceMaxInrPerMonth + 100 };
    },
  };
});

function req(url: string, method = "GET", body?: unknown): NextRequest {
  const init: RequestInit = {
    method,
    headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.41" },
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  return new NextRequest(new URL(url, "http://localhost:3000"), init as unknown as ConstructorParameters<typeof NextRequest>[1]);
}

async function getConsentToken(): Promise<string> {
  const res = await consentRoute(req("/api/consent", "POST", {
    purposes: ["advisor", "kyc", "order_tracking"],
    checkboxes: { advisor: true, kyc: true, order_tracking: true },
    language: "en",
  }));
  const json = await res.json();
  expect(res.status).toBe(200);
  return json.consentToken as string;
}

const KIRANA_PROFILE = { cityTier: 2, employeeCount: 3, numSites: 1, hasGstin: false, segment: "micro" };

async function getQuote(profile: Record<string, unknown> = KIRANA_PROFILE, extra: Record<string, unknown> = {}) {
  const res = await quoteRoute(req("/api/quote", "POST", {
    profile,
    needs: { categories: ["Connectivity", "Mobile"] },
    ...extra,
  }));
  expect(res.status).toBe(200);
  return res.json();
}

const ONE_RUPEE_BUNDLE = {
  items: [{
    productId: "P05", productName: "Anything", category: "Connectivity", unit: "per site",
    quantity: 1, unitPriceInr: 1, totalMonthlyInr: 1, oneTimeSetupInr: 0,
    minContractMonths: 1, typicalInstallDays: 1, reason: "tampered",
  }],
  held: [], additionsForDependency: [],
  monthlyTotalInr: 1, oneTimeSetupInr: 0, maxContractMonths: 1, maxTypicalInstallDays: 1,
};

describe("Order integrity (R-1, R-2)", () => {
  beforeEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    _resetMemoryRateLimits();
    _resetIdempotencyMemory();
    _resetDemandMemory();
    catalogueStub.bumpProductId = null;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("₹1 tamper: a body carrying a ₹1 P05 bundle and a free-text mask is signed at the catalogue total, never ₹1", async () => {
    const consentToken = await getConsentToken();
    const q = await getQuote();
    const res = await orderRoute(req("/api/order", "POST", {
      consentToken,
      quoteToken: q.quoteToken,
      bundle: ONE_RUPEE_BUNDLE,
      maskedGstin: "Ramesh Kumar 9876543210",
      segment: "micro",
    }));
    const json = await res.json();
    expect(res.status).toBe(200);
    const payload = decodeJwt(json.orderToken);
    expect(payload.monthlyTotalInr).toBe(q.quote.monthlyTotalInr);
    expect(payload.monthlyTotalInr).not.toBe(1);
    expect(payload).not.toHaveProperty("maskedGstin");
    expect(JSON.stringify(payload)).not.toContain("Ramesh");
  });

  it("old-style body: a ₹1 bundle without a quote token is refused with 400", async () => {
    const consentToken = await getConsentToken();
    const res = await orderRoute(req("/api/order", "POST", {
      consentToken,
      bundle: ONE_RUPEE_BUNDLE,
      maskedGstin: "Ramesh Kumar 9876543210",
    }));
    expect(res.status).toBe(400);
    expect(await res.json()).not.toHaveProperty("orderToken");
  });

  it("free-text maskedGstin is not present anywhere in the order token payload or the tracker response", async () => {
    const consentToken = await getConsentToken();
    const q = await getQuote();
    const res = await orderRoute(req("/api/order", "POST", {
      consentToken,
      quoteToken: q.quoteToken,
      maskedGstin: "Ramesh Kumar 9876543210",
      maskedUdyam: "UDYAM-Ramesh",
    }));
    const json = await res.json();
    expect(res.status).toBe(200);
    const payload = decodeJwt(json.orderToken);
    expect(Object.keys(payload)).not.toContain("maskedGstin");
    expect(Object.keys(payload)).not.toContain("maskedUdyam");
    expect(JSON.stringify(payload)).not.toMatch(/Ramesh|9876543210/);

    const track = await trackerRoute(req(`/api/tracker?token=${json.orderToken}`));
    const trackJson = await track.json();
    expect(track.status).toBe(200);
    expect(trackJson).not.toHaveProperty("maskedGstin");
    expect(trackJson).not.toHaveProperty("maskedUdyam");
    expect(JSON.stringify(trackJson)).not.toMatch(/Ramesh|9876543210/);
    expect(trackJson.monthlyTotalInr).toBe(q.quote.monthlyTotalInr);
  });

  it("the quote token itself carries no GSTIN, Udyam, name or free text", async () => {
    const res = await advisorRoute(req("/api/advisor", "POST", {
      buttonAnswers: { businessType: "Ramesh clinic", employeeCount: 4, numSites: 1, city: "Ludhiana" },
      gstinContext: { hasGstin: true, gstin: "03PJNXS4821G1ZB", tradeName: "Saffron Bakers", status: "Active", cityTier: 2 },
      language: "en",
    }));
    const json = await res.json();
    expect(res.status).toBe(200);
    const payload = decodeJwt(json.quoteToken);
    expect(JSON.stringify(payload)).not.toMatch(/03PJNXS4821G1ZB|Saffron|Ramesh|Ludhiana|•/);
    expect(Object.keys(payload.profile as object).sort()).toEqual(
      ["cityTier", "employeeCount", "gstinStatus", "hasGstin", "numSites", "segment"]
    );
  });

  it("a tampered quote token (payload edited to ₹1, signature kept) is refused with 401", async () => {
    const consentToken = await getConsentToken();
    const q = await getQuote();
    const [h, p, sig] = (q.quoteToken as string).split(".");
    const body = JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
    body.monthlyTotalInr = 1;
    const forged = [h, Buffer.from(JSON.stringify(body)).toString("base64url"), sig].join(".");
    const res = await orderRoute(req("/api/order", "POST", { consentToken, quoteToken: forged }));
    const json = await res.json();
    expect(res.status).toBe(401);
    expect(json.code).toBe("QUOTE_INVALID_OR_EXPIRED");
    expect(json).not.toHaveProperty("orderToken");
  });

  it("an expired quote token (older than 2 h) is refused with 401", async () => {
    const q = await getQuote();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 2 * 60 * 60 * 1000 + 60 * 1000);
    expect((await verifyQuoteToken(q.quoteToken)).valid).toBe(false);
    // Consent is also 2 h, so issue it at the new time to isolate the quote expiry.
    const freshConsent = await getConsentToken();
    const res = await orderRoute(req("/api/order", "POST", { consentToken: freshConsent, quoteToken: q.quoteToken }));
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("QUOTE_INVALID_OR_EXPIRED");
  });

  it("a consent token sent as quoteToken is refused with 401, and no other verifier accepts a quote token", async () => {
    const consentToken = await getConsentToken();
    const res = await orderRoute(req("/api/order", "POST", { consentToken, quoteToken: consentToken }));
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("QUOTE_INVALID_OR_EXPIRED");

    const q = await getQuote();
    expect((await verifyQuoteToken(q.quoteToken)).valid).toBe(true);
    expect((await verifyConsentToken(q.quoteToken)).valid).toBe(false);
    expect((await verifyOrderToken(q.quoteToken)).valid).toBe(false);
    const order = await (await orderRoute(req("/api/order", "POST", { consentToken, quoteToken: q.quoteToken }))).json();
    expect((await verifyQuoteToken(order.orderToken)).valid).toBe(false);
    const swapped = await orderRoute(req("/api/order", "POST", { consentToken: q.quoteToken, quoteToken: q.quoteToken }));
    expect(swapped.status).toBe(401);
  });

  it('/api/quote with priceMode "min" signs (and returns) the "mid" total', async () => {
    const mid = await getQuote();
    const min = await getQuote(KIRANA_PROFILE, { options: { priceMode: "min" } });
    const max = await getQuote(KIRANA_PROFILE, { options: { priceMode: "max" } });
    expect(decodeJwt(min.quoteToken).monthlyTotalInr).toBe(mid.quote.monthlyTotalInr);
    expect(decodeJwt(max.quoteToken).monthlyTotalInr).toBe(mid.quote.monthlyTotalInr);
    expect(min.bundle.monthlyTotalInr).toBe(mid.bundle.monthlyTotalInr);
    expect(min.quote.monthlyTotalInr).toBe(mid.quote.monthlyTotalInr);
  });

  it("/api/quote ignores a client yearlyDiscountPercent: sending 50 yields the server's 10", async () => {
    const plain = await getQuote();
    const greedy = await getQuote(KIRANA_PROFILE, { options: { yearlyDiscountPercent: 50, priceMode: "min" } });
    expect(YEARLY_DISCOUNT_PERCENT).toBe(10);
    expect(greedy.quote.yearlyPlan.discountPercent).toBe(YEARLY_DISCOUNT_PERCENT);
    expect(greedy.quote.yearlyPlan.monthlyEquivalentInr).toBe(plain.quote.yearlyPlan.monthlyEquivalentInr);
    expect(greedy.quote.yearlyPlan.annualTotalInr).toBe(plain.quote.yearlyPlan.annualTotalInr);
    expect(greedy.quote.monthlyTotalInr).toBe(plain.quote.monthlyTotalInr);
  });

  it("a quote token whose items no longer match the catalogue is refused with 409 QUOTE_STALE", async () => {
    const consentToken = await getConsentToken();
    const q = await getQuote();
    catalogueStub.bumpProductId = q.bundle.items[0].productId;
    const res = await orderRoute(req("/api/order", "POST", { consentToken, quoteToken: q.quoteToken }));
    const json = await res.json();
    expect(res.status).toBe(409);
    expect(json.code).toBe("QUOTE_STALE");
    expect(json).not.toHaveProperty("orderToken");
  });

  it("property: 20 seeded random profiles, quote → order, the signed order equals quote() and never 409s", async () => {
    // mulberry32: deterministic, so a failure is reproducible.
    let seed = 0x5a7e1;
    const rand = () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const segments = ["micro", "prof", "multi", "mfg"] as const;

    for (let i = 0; i < 20; i++) {
      _resetMemoryRateLimits();
      _resetIdempotencyMemory();
      const hasGstin = rand() < 0.5;
      const profile = {
        segment: segments[Math.floor(rand() * segments.length)],
        employeeCount: 1 + Math.floor(rand() * 30),
        numSites: 1 + Math.floor(rand() * 4),
        cityTier: 1 + Math.floor(rand() * 2),
        hasGstin,
        gstinStatus: hasGstin ? "Active" : null,
      };
      const consentToken = await getConsentToken();
      const qRes = await quoteRoute(req("/api/quote", "POST", { profile }));
      const q = await qRes.json();
      expect(qRes.status, JSON.stringify(profile)).toBe(200);

      const res = await orderRoute(req("/api/order", "POST", {
        consentToken, quoteToken: q.quoteToken, yearly: rand() < 0.5, segment: profile.segment,
      }));
      const json = await res.json();
      expect(res.status, `profile ${JSON.stringify(profile)} -> ${json.code}`).toBe(200);

      const payload = decodeJwt(json.orderToken) as { monthlyTotalInr: number; bundleSummary: { id: string; qty: number }[] };
      expect(payload.monthlyTotalInr).toBe(q.quote.monthlyTotalInr);
      expect(json.monthlyTotalInr).toBe(q.quote.monthlyTotalInr);
      const signedItems = payload.bundleSummary.map((b) => `${b.id}x${b.qty}`).sort();
      const quotedItems = (q.bundle.items as { productId: string; quantity: number }[])
        .map((it) => `${it.productId}x${it.quantity}`).sort();
      expect(signedItems).toEqual(quotedItems);
    }
  });
});
