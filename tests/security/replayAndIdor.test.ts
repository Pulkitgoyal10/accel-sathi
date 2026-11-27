// @vitest-environment node
/** V10b: A5 and A6 against the real route handlers. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { Browser, ORIGIN, startShop } from "../helpers/shop";
import * as s from "../../src/server/db/schema";
import { _resetMemoryRateLimits } from "../../src/server/ratelimit";
import { GET as orderGet } from "../../src/app/api/account/orders/[id]/route";
import { GET as receiptGet } from "../../src/app/api/orders/[id]/receipt/route";
import { POST as replayPost } from "../../src/app/api/break-it/replay-webhook/route";
import { MADE_UP_ORDER, OTHER_PERSONS_ORDER, judgeA5, judgeA6 } from "../../src/lib/breakIt";
import { replayReportSchema, type ReplayReport } from "../../src/lib/breakItContract";

let shop: Awaited<ReturnType<typeof startShop>>;
let stranger: Browser;

beforeAll(async () => {
  shop = await startShop();
  vi.stubEnv("MOCK_WEBHOOK_SECRET", "test-webhook-secret-123456");
  const owner = new Browser(shop.auth);
  const ownerId = await owner.signIn("victim@example.test");
  stranger = new Browser(shop.auth);
  await stranger.signIn("stranger@example.test");
  await shop.db.insert(s.orders).values({ id: OTHER_PERSONS_ORDER, userId: ownerId, idempotencyKey: "k1", status: "LIVE", totalPaise: 99900, source: "seed" });
  await shop.db.insert(s.orderEvents).values({ id: "e1", orderId: OTHER_PERSONS_ORDER, status: "PAID", source: "seed" });
  await shop.db.insert(s.payments).values({ id: "pay_1", orderId: OTHER_PERSONS_ORDER, provider: "mock", intentId: "pi_seed_000001", status: "succeeded", amountPaise: 99900, method: "upi_id", source: "seed" });
}, 60_000);
afterAll(async () => {
  await shop.stop();
});
beforeEach(() => _resetMemoryRateLimits());

const read = async (handler: typeof orderGet, b: Browser, path: string, id: string) => {
  const res = await handler(new NextRequest(`${ORIGIN}${path}`, { headers: b.headers() }), { params: Promise.resolve({ id }) });
  return { status: res.status, code: res.ok ? undefined : ((await res.json()) as { code?: string }).code };
};

describe("A5: reading someone else's order", () => {
  it("answers a stranger and a guest the same for a real order and a made-up one", async () => {
    for (const b of [stranger, new Browser(shop.auth)]) {
      const other = await read(orderGet, b, `/api/account/orders/${OTHER_PERSONS_ORDER}`, OTHER_PERSONS_ORDER);
      const madeUp = await read(orderGet, b, `/api/account/orders/${MADE_UP_ORDER}`, MADE_UP_ORDER);
      const receipt = await read(receiptGet as typeof orderGet, b, `/api/orders/${OTHER_PERSONS_ORDER}/receipt`, OTHER_PERSONS_ORDER);
      expect(other).toEqual(madeUp);
      expect([401, 404]).toContain(other.status);
      expect(judgeA5(other, madeUp, receipt)).toBe("blocked");
    }
  });

  it("turns red if anything is served or the answers differ", () => {
    const no = { status: 404, code: "NOT_FOUND" };
    expect(judgeA5({ status: 200 }, no, no)).toBe("unexpected");
    expect(judgeA5({ status: 401, code: "SIGN_IN_REQUIRED" }, no, no)).toBe("unexpected");
    expect(judgeA5({ status: 429 }, no, no)).toBe("error");
  });
});

describe("A6: replaying a payment webhook", () => {
  const replay = async () => {
    const res = await new Browser(shop.auth).call(replayPost, "/api/break-it/replay-webhook", {});
    return replayReportSchema.parse(res.body);
  };

  it("ignores the second delivery and captures nothing again", async () => {
    const rows = async () => [(await shop.db.select().from(s.payments)).length, (await shop.db.select().from(s.orderEvents)).length, (await shop.db.select().from(s.outbox)).length];
    const before = await rows();
    const report = await replay();
    expect(report.replay).toEqual({ status: 200, outcome: "duplicate" });
    expect(report.before).toEqual({ captures: 1, paidEvents: 1, status: "LIVE" });
    expect(report.after).toEqual(report.before);
    expect(await rows()).toEqual(before);
    expect(judgeA6(400, report)).toBe("blocked");
  });

  it("turns red for an accepted forgery or a second capture", async () => {
    const report = await replay();
    const twice: ReplayReport = { ...report, after: { ...report.after, captures: 2 } };
    expect(judgeA6(200, report)).toBe("unexpected");
    expect(judgeA6(400, twice)).toBe("unexpected");
    expect(judgeA6(400, null)).toBe("error");
  });

  it("accepts no input from the caller", async () => {
    const res = await new Browser(shop.auth).call(replayPost, "/api/break-it/replay-webhook", { orderId: "ord_1" });
    expect(res.status).toBe(400);
  });
});
