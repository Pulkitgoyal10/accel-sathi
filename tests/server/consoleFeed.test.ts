// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET as feedRoute } from "@/app/api/console/feed/route";
import { POST as orderRoute } from "@/app/api/order/route";
import { _resetMemoryRateLimits, RATE_LIMITS } from "@/server/ratelimit";
import { signConsentToken } from "@/server/tokens";
import { _resetDemandMemory, recordOrder } from "@/server/demandSignal";
import { nextPollDelay, POLL_MS } from "@/components/console/LiveNowPanel";

const req = (url: string, method = "GET", body?: unknown) =>
  new NextRequest(new URL(url, "http://localhost:3000"), {
    method,
    headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.50" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  } as unknown as ConstructorParameters<typeof NextRequest>[1]);

const item = (productId: string) => ({
  productId, productName: "X", category: "Connectivity", unit: "per site", quantity: 1,
  unitPriceInr: 1, totalMonthlyInr: 1, oneTimeSetupInr: 0, minContractMonths: 12,
  typicalInstallDays: 5, reason: "r",
});

async function placeOrder(segment: string | undefined) {
  const consentToken = await signConsentToken(["advisor", "kyc", "order_tracking"], "en");
  return orderRoute(req("/api/order", "POST", {
    consentToken,
    bundle: {
      items: [item("P01"), item("P07")],
      monthlyTotalInr: 2, oneTimeSetupInr: 0, maxContractMonths: 12, maxTypicalInstallDays: 5,
    },
    segment,
  }));
}

describe("GET /api/console/feed", () => {
  beforeEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    _resetMemoryRateLimits();
    _resetDemandMemory();
  });

  it("returns the documented shape, uncached, with only allowlisted event keys", async () => {
    await recordOrder({ segment: "micro", productIds: ["P01"], ts: "2026-11-24T10:00:00.000Z" });
    const res = await feedRoute(req("/api/console/feed"));
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(json.ok).toBe(true);
    expect(json.source).toBe("memory");
    expect(json.events).toHaveLength(1);
    expect(Object.keys(json.events[0]).sort()).toEqual(["productIds", "segment", "ts"]);
    expect(typeof json.productNames.P01).toBe("string");
  });

  it("is empty (not an error) when nothing has been ordered", async () => {
    const json = await (await feedRoute(req("/api/console/feed"))).json();
    expect(json).toMatchObject({ ok: true, events: [] });
  });

  it("rate-limits at the 'feed' category (30/min) with 429 and Retry-After", async () => {
    expect(RATE_LIMITS.feed.max).toBe(30);
    for (let i = 0; i < 30; i++) {
      expect((await feedRoute(req("/api/console/feed"))).status).toBe(200);
    }
    const res = await feedRoute(req("/api/console/feed"));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBeTruthy();
  });

  it("an order with a segment shows up in the feed", async () => {
    expect((await placeOrder("prof")).status).toBe(200);
    const json = await (await feedRoute(req("/api/console/feed"))).json();
    expect(json.events[0]).toMatchObject({ segment: "prof", productIds: ["P01", "P07"] });
  });

  it("an order without a valid segment still succeeds and records nothing", async () => {
    expect((await placeOrder(undefined)).status).toBe(200);
    expect((await placeOrder("retail")).status).toBe(200);
    const json = await (await feedRoute(req("/api/console/feed"))).json();
    expect(json.events).toEqual([]);
  });
});

describe("Live now polling schedule", () => {
  it("polls every 5 s and backs off to a 30 s cap", () => {
    expect(POLL_MS).toBe(5000);
    expect(nextPollDelay(0)).toBe(5000);
    expect(nextPollDelay(1)).toBe(10000);
    expect(nextPollDelay(2)).toBe(20000);
    expect(nextPollDelay(5)).toBe(30000);
  });
});
