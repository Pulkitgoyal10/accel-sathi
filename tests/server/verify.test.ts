// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as verifyRoute } from "@/app/api/verify/route";
import { POST as orderRoute } from "@/app/api/order/route";
import { signConsentToken, signOrderToken, signQuoteToken, verifyQuoteToken } from "@/server/tokens";
import { _resetMemoryRateLimits } from "@/server/ratelimit";
import { _resetIdempotencyMemory } from "@/server/idempotency";
import { _resetDemandMemory } from "@/server/demandSignal";
import { VerifyResponseSchema, tokenFromHash, verifyPath } from "@/lib/verifyContract";
import { signedQuoteFor } from "../helpers/signedQuote";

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

const SCHEMA_KEYS = ["code", "expiresAt", "genuine", "items", "matches", "monthlyTotalInr", "recomputed", "ruleCodes"];

function post(url: string, body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(new URL(url, "http://localhost:3000"), {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.61", ...headers },
    body: JSON.stringify(body),
  } as unknown as ConstructorParameters<typeof NextRequest>[1]);
}

async function verify(token: string) {
  const res = await verifyRoute(post("/api/verify", { token }));
  return { res, json: await res.json() };
}

/** Edits a JWT's payload and keeps the original signature (what a tamperer can do). */
function tamper(token: string, edit: (claims: Record<string, unknown>) => void): string {
  const [h, p, sig] = token.split(".");
  const claims = JSON.parse(Buffer.from(p, "base64url").toString("utf8")) as Record<string, unknown>;
  edit(claims);
  return [h, Buffer.from(JSON.stringify(claims)).toString("base64url"), sig].join(".");
}

describe("POST /api/verify (R5)", () => {
  beforeEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    catalogueStub.bumpProductId = null;
    _resetMemoryRateLimits();
    _resetIdempotencyMemory();
    _resetDemandMemory();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("a genuine quote token: genuine, recomputed and matches are all true", async () => {
    const q = await signedQuoteFor(["P01", "P07"]);
    const { res, json } = await verify(q.quoteToken);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(json.genuine).toBe(true);
    expect(json.recomputed).toBe(true);
    expect(json.matches).toBe(true);
    expect(json.code).toBe("VERIFIED");
    expect(json.monthlyTotalInr).toBe(q.monthlyTotalInr);
    expect(json.items.map((i: { id: string }) => i.id).sort()).toEqual([...q.itemIds].sort());
    for (const item of json.items) {
      expect(item.name.length).toBeGreaterThan(0);
      expect(item.qty).toBeGreaterThanOrEqual(1);
    }
    const lineSum = json.items.reduce((s: number, i: { monthlyInr: number }) => s + i.monthlyInr, 0);
    expect(lineSum).toBe(json.monthlyTotalInr);
    const signed = await verifyQuoteToken(q.quoteToken);
    expect(json.ruleCodes).toEqual(signed.payload!.ruleCodes);
    expect(Date.parse(json.expiresAt)).toBeGreaterThan(Date.now());
  });

  it("payload edited to ₹1 (signature kept): genuine:false and nothing from the payload is echoed", async () => {
    const q = await signedQuoteFor(["P01", "P07"]);
    const forged = tamper(q.quoteToken, (c) => { c.monthlyTotalInr = 1; });
    const { res, json } = await verify(forged);
    expect(res.status).toBe(200);
    expect(json).toEqual({
      genuine: false, recomputed: false, matches: false, code: "TOKEN_INVALID",
      items: [], monthlyTotalInr: null, ruleCodes: [], expiresAt: null,
    });
    expect(JSON.stringify(json)).not.toContain("P01");
  });

  it("a genuine token whose items no longer match the catalogue: matches:false", async () => {
    const q = await signedQuoteFor(["P01", "P07"]);
    catalogueStub.bumpProductId = "P01";
    const { json } = await verify(q.quoteToken);
    expect(json.genuine).toBe(true);
    expect(json.recomputed).toBe(true);
    expect(json.matches).toBe(false);
    expect(json.code).toBe("MISMATCH");
    // The total shown is today's recompute, not the signed one.
    expect(json.monthlyTotalInr).not.toBe(q.monthlyTotalInr);
  });

  it("a genuine token naming a product the catalogue no longer has: matches:false", async () => {
    const signed = await verifyQuoteToken((await signedQuoteFor(["P01"])).quoteToken);
    const payload = { ...signed.payload!, items: [...signed.payload!.items, { id: "P99", qty: 1 }] };
    const { json } = await verify(await signQuoteToken(payload));
    expect(json.genuine).toBe(true);
    expect(json.matches).toBe(false);
    expect(json.items.map((i: { id: string }) => i.id)).not.toContain("P99");
  });

  it("an expired token: code TOKEN_EXPIRED, genuine:false, nothing echoed", async () => {
    const q = await signedQuoteFor(["P01"]);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 3 * 60 * 60 * 1000);
    const { res, json } = await verify(q.quoteToken);
    expect(res.status).toBe(200);
    expect(json.code).toBe("TOKEN_EXPIRED");
    expect(json.genuine).toBe(false);
    expect(json.items).toEqual([]);
    expect(json.monthlyTotalInr).toBeNull();
  });

  it("an order token from /api/order verifies with the same recompute and agrees with the order", async () => {
    const q = await signedQuoteFor(["P01", "P07"]);
    const consentToken = await signConsentToken(["advisor", "kyc", "order_tracking"], "en");
    const orderRes = await orderRoute(post("/api/order", { consentToken, quoteToken: q.quoteToken, segment: "prof" }));
    const order = await orderRes.json();
    expect(orderRes.status).toBe(200);
    const { json } = await verify(order.orderToken);
    expect(json).toMatchObject({ genuine: true, recomputed: true, matches: true, code: "VERIFIED" });
    expect(json.monthlyTotalInr).toBe(order.monthlyTotalInr);
    expect(json.ruleCodes.length).toBeGreaterThan(0);
  });

  it("an order token signed without a profile is genuine but not recomputable", async () => {
    const token = await signOrderToken({
      orderId: "ORD-2026-ABC123", bundleSummary: [{ id: "P01", qty: 1 }], monthlyTotalInr: 1,
      setupFeeInr: 0, contractMonths: 12, orderDateIso: "2026-07-15", billing: "monthly",
    });
    const { json } = await verify(token);
    expect(json).toMatchObject({ genuine: true, recomputed: false, matches: false, code: "NOT_RECOMPUTABLE", items: [] });
    expect(json.monthlyTotalInr).toBeNull();
  });

  it("a consent token (wrong type) is not genuine", async () => {
    const consent = await signConsentToken(["advisor"], "en");
    const { json } = await verify(consent);
    expect(json.code).toBe("TOKEN_INVALID");
    expect(json.genuine).toBe(false);
  });

  it("the response JSON has no key outside the schema (genuine, tampered and expired)", async () => {
    const q = await signedQuoteFor(["P01", "P07"]);
    const cases = [q.quoteToken, tamper(q.quoteToken, (c) => { c.monthlyTotalInr = 1; })];
    for (const token of cases) {
      const { json } = await verify(token);
      expect(Object.keys(json).sort()).toEqual(SCHEMA_KEYS);
      expect(VerifyResponseSchema.safeParse(json).success).toBe(true);
      for (const item of json.items) expect(Object.keys(item).sort()).toEqual(["id", "monthlyInr", "name", "qty"]);
    }
  });

  it("rejects a malformed body with 400 and extra fields with 400", async () => {
    expect((await verifyRoute(post("/api/verify", { token: "not a jwt" }))).status).toBe(400);
    expect((await verifyRoute(post("/api/verify", {}))).status).toBe(400);
    const q = await signedQuoteFor(["P01"]);
    expect((await verifyRoute(post("/api/verify", { token: q.quoteToken, monthlyTotalInr: 1 }))).status).toBe(400);
  });

  it("uses the writes bucket, not the lookups bucket", async () => {
    const src = (await import("node:fs")).readFileSync("src/app/api/verify/route.ts", "utf8");
    expect(src).toMatch(/validateRequest\(request, VerifyRequestSchema, "writes"\)/);
    expect(src).toContain("recomputeFromQuoteToken(");
  });

  it("verify links carry the token in the fragment, never the query string", () => {
    const path = verifyPath("aaa.bbb.ccc");
    expect(path).toBe("/verify#t=aaa.bbb.ccc");
    expect(path).not.toContain("?");
    expect(tokenFromHash("#t=aaa.bbb.ccc")).toBe("aaa.bbb.ccc");
    expect(tokenFromHash("")).toBeNull();
  });
});
