// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST as orderRoute } from "@/app/api/order/route";
import { _resetMemoryRateLimits } from "@/server/ratelimit";
import { signConsentToken } from "@/server/tokens";
import { _resetDemandMemory, getFeed, getPopularity } from "@/server/demandSignal";
import { _resetIdempotencyMemory, readIdempotencyKey } from "@/server/idempotency";

const KEY_A = "3f2b8c1e-7a4d-4e5f-9b6a-1c2d3e4f5a6b";
const KEY_B = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";

const item = (productId: string) => ({
  productId, productName: "X", category: "Connectivity", unit: "per site", quantity: 1,
  unitPriceInr: 1, totalMonthlyInr: 1, oneTimeSetupInr: 0, minContractMonths: 12,
  typicalInstallDays: 5, reason: "r",
});

async function place(key: string | undefined, rawHeader?: string) {
  const consentToken = await signConsentToken(["advisor", "kyc", "order_tracking"], "en");
  const headers: Record<string, string> = { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.77" };
  if (key !== undefined) headers["Idempotency-Key"] = key;
  if (rawHeader !== undefined) headers["Idempotency-Key"] = rawHeader;
  const req = new NextRequest(new URL("/api/order", "http://localhost:3000"), {
    method: "POST",
    headers,
    body: JSON.stringify({
      consentToken,
      bundle: {
        items: [item("P01"), item("P07")],
        monthlyTotalInr: 2, oneTimeSetupInr: 0, maxContractMonths: 12, maxTypicalInstallDays: 5,
      },
      segment: "micro",
    }),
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

  it("same key returns the same order, flags the replay, and emits one demand event", async () => {
    const first = await place(KEY_A);
    const second = await place(KEY_A);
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

  it("two simultaneous requests with one key yield one order and one demand event", async () => {
    const [r1, r2] = await Promise.all([place(KEY_A), place(KEY_A)]);
    const [a, b] = [await r1.json(), await r2.json()];
    expect(a.orderId).toBe(b.orderId);
    expect(await getFeed(20)).toHaveLength(1);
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
