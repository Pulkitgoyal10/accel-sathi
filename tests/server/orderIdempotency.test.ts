// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST as orderRoute } from "@/app/api/order/route";
import { _resetMemoryRateLimits } from "@/server/ratelimit";
import { signConsentToken } from "@/server/tokens";
import { _resetDemandMemory, getFeed, getPopularity } from "@/server/demandSignal";
import { _resetIdempotencyMemory, readIdempotencyKey, canonicalJson, hashRequestBody } from "@/server/idempotency";
import { signedQuoteFor } from "../helpers/signedQuote";

const KEY_A = "3f2b8c1e-7a4d-4e5f-9b6a-1c2d3e4f5a6b";
const KEY_B = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";

interface OrderBody {
  consentToken: string;
  quoteToken: string;
  segment?: string;
  yearly?: boolean;
}

/** A fresh, genuine order body: a real consent token and a real signed quote. */
async function freshBody(productIds: string[] = ["P01", "P07"]): Promise<OrderBody> {
  const consentToken = await signConsentToken(["advisor", "kyc", "order_tracking"], "en");
  const { quoteToken } = await signedQuoteFor(productIds);
  return { consentToken, quoteToken, segment: "micro" };
}

/**
 * Places an order. A retry is the SAME body with the same key (that is what the client
 * sends), so tests that replay pass the body they used the first time.
 */
async function place(key: string | undefined, rawHeader?: string, body?: OrderBody) {
  const headers: Record<string, string> = { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.77" };
  if (key !== undefined) headers["Idempotency-Key"] = key;
  if (rawHeader !== undefined) headers["Idempotency-Key"] = rawHeader;
  const req = new NextRequest(new URL("/api/order", "http://localhost:3000"), {
    method: "POST",
    headers,
    body: JSON.stringify(body ?? (await freshBody())),
  } as unknown as ConstructorParameters<typeof NextRequest>[1]);
  return orderRoute(req);
}

describe("POST /api/order Idempotency-Key", () => {
  beforeEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    _resetMemoryRateLimits();
    _resetDemandMemory();
    _resetIdempotencyMemory();
  });

  it("same key + same body returns the same order, flags the replay, and emits one demand event", async () => {
    const body = await freshBody();
    const first = await place(KEY_A, undefined, body);
    // Same fields in another key order: the canonical body hash is unchanged.
    const second = await place(KEY_A, undefined, { segment: body.segment, quoteToken: body.quoteToken, consentToken: body.consentToken });
    const a = await first.json();
    const b = await second.json();
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.headers.get("Idempotent-Replay")).toBeNull();
    expect(second.headers.get("Idempotent-Replay")).toBe("true");
    expect(b.orderId).toBe(a.orderId);
    expect(b.orderToken).toBe(a.orderToken);
    expect(await getFeed(20)).toHaveLength(1);
    expect((await getPopularity("micro")).P01).toBe(1);
  });

  it("different keys create different orders and two demand events", async () => {
    const a = await (await place(KEY_A)).json();
    const res = await place(KEY_B);
    const b = await res.json();
    expect(res.headers.get("Idempotent-Replay")).toBeNull();
    expect(b.orderId).not.toBe(a.orderId);
    expect(await getFeed(20)).toHaveLength(2);
  });

  it("two simultaneous requests with one key and one body yield one order and one demand event", async () => {
    const body = await freshBody();
    const [r1, r2] = await Promise.all([place(KEY_A, undefined, body), place(KEY_A, undefined, body)]);
    const [a, b] = [await r1.json(), await r2.json()];
    expect(a.orderId).toBe(b.orderId);
    expect(await getFeed(20)).toHaveLength(1);
  });

  it("same key + different body → 409 IDEMPOTENCY_KEY_REUSED and no second order", async () => {
    const first = await (await place(KEY_A, undefined, await freshBody(["P01", "P07"]))).json();
    expect(first.ok).toBe(true);

    // Another quote (different products) under the same key.
    const otherQuote = await place(KEY_A, undefined, await freshBody(["P01"]));
    const json = await otherQuote.json();
    expect(otherQuote.status).toBe(409);
    expect(json.code).toBe("IDEMPOTENCY_KEY_REUSED");
    expect(json).not.toHaveProperty("orderToken");
    expect(JSON.stringify(json)).not.toContain(first.orderId);

    // Only the billing choice changed: still a different body.
    const body = await freshBody();
    const a = await place(KEY_B, undefined, body);
    expect(a.status).toBe(200);
    const b = await place(KEY_B, undefined, { ...body, yearly: true });
    expect(b.status).toBe(409);
    expect(await getFeed(20)).toHaveLength(2);
  });

  it("concurrent requests with one key and different bodies: one order, the other 409", async () => {
    const [b1, b2] = [await freshBody(["P01", "P07"]), await freshBody(["P01"])];
    const [r1, r2] = await Promise.all([place(KEY_A, undefined, b1), place(KEY_A, undefined, b2)]);
    expect([r1.status, r2.status].sort()).toEqual([200, 409]);
    expect(await getFeed(20)).toHaveLength(1);
  });

  it("a replay with an invalid consent token → 401, never the stored order", async () => {
    const body = await freshBody();
    const first = await (await place(KEY_A, undefined, body)).json();
    expect(first.ok).toBe(true);

    const res = await place(KEY_A, undefined, { ...body, consentToken: "not-a-token" });
    const json = await res.json();
    expect(res.status).toBe(401);
    expect(json.code).toBe("CONSENT_INVALID_OR_EXPIRED");
    expect(res.headers.get("Idempotent-Replay")).toBeNull();
    expect(JSON.stringify(json)).not.toContain(first.orderId);
  });

  it("a replay with an invalid quote token → 401, never the stored order", async () => {
    const body = await freshBody();
    await place(KEY_A, undefined, body);
    const res = await place(KEY_A, undefined, { ...body, quoteToken: "not-a-token" });
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("QUOTE_INVALID_OR_EXPIRED");
  });

  it("canonicalJson ignores key order and undefined fields; hashRequestBody follows it", () => {
    expect(canonicalJson({ b: 1, a: { d: [1, { y: 2, x: 1 }], c: undefined } })).toBe('{"a":{"d":[1,{"x":1,"y":2}]},"b":1}');
    expect(hashRequestBody({ a: 1, b: "x" })).toBe(hashRequestBody({ b: "x", a: 1 }));
    expect(hashRequestBody({ a: 1 })).not.toBe(hashRequestBody({ a: 2 }));
    expect(hashRequestBody({ a: 1 })).toMatch(/^[0-9a-f]{64}$/);
  });

  it.each([
    ["not a uuid", "hello"],
    ["uuid v1", "c232ab00-9414-11ec-b3c8-9f6bdeced846"],
    ["empty", ""],
  ])("rejects a malformed key (%s) with 400 and creates nothing", async (_n, bad) => {
    const res = await place(undefined, bad);
    const json = await res.json();
    expect(res.status).toBe(400);
    expect(json.code).toBe("INVALID_IDEMPOTENCY_KEY");
    expect(await getFeed(20)).toHaveLength(0);
  });

  it("without a key the route behaves as before: every call is a new order", async () => {
    const a = await (await place(undefined)).json();
    const b = await (await place(undefined)).json();
    expect(a.orderId).not.toBe(b.orderId);
  });

  it("readIdempotencyKey accepts v4 (any case) and rejects the rest", () => {
    expect(readIdempotencyKey(new Headers())).toEqual({ ok: true, key: null });
    expect(readIdempotencyKey(new Headers({ "Idempotency-Key": KEY_A.toUpperCase() }))).toEqual({ ok: true, key: KEY_A });
    expect(readIdempotencyKey(new Headers({ "Idempotency-Key": "nope" }))).toEqual({ ok: false });
  });
});
