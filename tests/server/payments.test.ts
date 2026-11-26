// @vitest-environment node
/** V4c: the mock bank, the signed webhook, expiry and orders, through the real routes and PGlite. */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { randomUUID, createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import * as s from "../../src/server/db/schema";
import { Browser, startShop, type Json } from "../helpers/shop";
import { _resetMemoryRateLimits } from "../../src/server/ratelimit";
import { _setRedisForTests } from "../../src/server/redis";
import { mockProvider, WEBHOOK_SIGNATURE_HEADER } from "../../src/server/payments/provider";
import { _setBankTimingForTests, SLOW_BANK_MS } from "../../src/server/payments/mockBank";
import { expirePendingOrders } from "../../src/server/payments/settle";
import { verifyOrderToken } from "../../src/server/tokens";
import { POST as reviewPost } from "../../src/app/api/checkout/review/route";
import { POST as consentPost } from "../../src/app/api/consent/route";
import { POST as orderPost } from "../../src/app/api/order/route";
import { POST as cartPost } from "../../src/app/api/cart/route";
import { POST as webhookPost } from "../../src/app/api/payments/webhook/route";
import { GET as intentGet, POST as intentPost } from "../../src/app/api/payments/intent/[intentId]/route";
import { GET as orderGet } from "../../src/app/api/account/orders/[id]/route";
import { GET as ordersGet } from "../../src/app/api/account/orders/route";
import { POST as jobsPost } from "../../src/app/api/jobs/run/route";

const SECRET = "test-webhook-secret-0123456789";
let shop: Awaited<ReturnType<typeof startShop>>;
beforeAll(async () => {
  shop = await startShop();
}, 60_000);
afterAll(async () => {
  _setRedisForTests(undefined);
  _setBankTimingForTests();
  await shop.stop();
});
beforeEach(() => {
  vi.stubEnv("MOCK_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("PAYMENT_PROVIDER", "mock");
  vi.stubEnv("OTP_MODE", "demo");
  _resetMemoryRateLimits();
  _setRedisForTests(null);
});

const PURPOSES = ["advisor", "kyc", "order_tracking"];

async function placedOrder(b = new Browser(shop.auth)) {
  const userId = await b.signIn();
  await b.addToCart("P04", "P23");
  const review = await b.call(reviewPost, "/api/checkout/review", {});
  const consent = await b.call(consentPost, "/api/consent", { purposes: PURPOSES, checkboxes: Object.fromEntries(PURPOSES.map((p) => [p, true])) });
  const res = await b.call(
    orderPost,
    "/api/order",
    { consentToken: consent.body.consentToken, quoteToken: review.body.quoteToken, paymentMethod: "upi_qr", install: { city: "Indore", area: "Main Market" } },
    { "idempotency-key": randomUUID() }
  );
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  const orderId = String(res.body.orderId);
  const intentId = String(res.body.payUrl).replace("/pay/mock/", "");
  return { b, userId, orderId, intentId };
}

const orderRow = async (id: string) => (await shop.db.select().from(s.orders).where(eq(s.orders.id, id)))[0];
const paymentsOf = (id: string) => shop.db.select().from(s.payments).where(eq(s.payments.orderId, id));
const eventsOf = async (id: string) => (await shop.db.select().from(s.orderEvents).where(eq(s.orderEvents.orderId, id))).map((e) => e.status).sort();
const topicsOf = async (id: string) => (await shop.db.select().from(s.outbox)).filter((r) => (r.payload as { orderId: string }).orderId === id).map((r) => r.topic).sort();
const webhooksFor = async (intentId: string) => (await shop.db.select().from(s.webhookEvents)).filter((w) => (w.body as { intentId: string }).intentId === intentId);

const withIntent = (handler: typeof intentGet, intentId: string) => (r: NextRequest) => handler(r, { params: Promise.resolve({ intentId }) });
const pay = (b: Browser, intentId: string, outcome: string, extra: Json = {}) =>
  b.call(withIntent(intentPost, intentId), `/api/payments/intent/${intentId}`, { outcome, method: "upi_qr", billing: "monthly", ...extra });
const readIntent = async (b: Browser, intentId: string) => {
  const res = await b.raw(withIntent(intentGet, intentId), `/api/payments/intent/${intentId}`, { method: "GET" });
  return { status: res.status, body: (await res.json()) as Json };
};
const readOrder = async (b: Browser, id: string) => {
  const res = await b.raw((r) => orderGet(r, { params: Promise.resolve({ id }) }), `/api/account/orders/${id}`, { method: "GET" });
  return (await res.json()) as { order: Json; payUrl: string | null; verifyUrl: string | null; milestones: unknown[] };
};

/** An outside caller of the webhook: whatever bytes and signature it likes. */
async function webhook(raw: string, signature?: string) {
  const res = await webhookPost(
    new NextRequest("http://localhost:3000/api/payments/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.99.0.1", ...(signature ? { [WEBHOOK_SIGNATURE_HEADER]: signature } : {}) },
      body: raw,
    })
  );
  return { status: res.status, body: (await res.json()) as Json };
}
const eventBody = (intentId: string, amountPaise: number, type = "payment.captured", id = `evt_${intentId}.captured`) =>
  JSON.stringify({ id, type, intentId, amountPaise });

describe("the intent", () => {
  it("is for exactly the order total", async () => {
    const { b, orderId, intentId } = await placedOrder();
    const order = await orderRow(orderId);
    expect(await paymentsOf(orderId)).toMatchObject([{ intentId, amountPaise: order.totalPaise, status: "pending", provider: "mock" }]);
    expect((await readIntent(b, intentId)).body).toMatchObject({ amountPaise: order.totalPaise, orderId });
    expect((await readOrder(b, orderId)).payUrl).toBe(`/pay/mock/${intentId}`);
  });

  it("belongs to its owner: another account can neither see nor pay it", async () => {
    const { intentId, orderId } = await placedOrder();
    const other = new Browser(shop.auth);
    await other.signIn();
    expect((await readIntent(other, intentId)).status).toBe(404);
    expect((await pay(other, intentId, "success")).status).toBe(404);
    expect((await orderRow(orderId)).status).toBe("PENDING");
  });

  it("choosing yearly recomputes the order and the intent together; a sent amount is ignored", async () => {
    const { b, orderId, intentId } = await placedOrder();
    const yearly = (await readIntent(b, intentId)).body.yearlyPaise as number;
    expect((await pay(b, intentId, "success", { billing: "yearly", amountPaise: 100 })).status).toBe(200);
    expect(await orderRow(orderId)).toMatchObject({ totalPaise: yearly, status: "PAID" });
    expect(await paymentsOf(orderId)).toMatchObject([{ amountPaise: yearly, status: "succeeded" }]);
  });
});

describe("the webhook", () => {
  it.each([
    ["no signature", () => undefined],
    ["a signature made with another secret", (raw: string) => createHmac("sha256", "another-secret-0123456789").update(raw).digest("hex")],
    ["a signature for different bytes", (raw: string) => mockProvider.sign(`${raw} `)],
    ["junk", () => "zz"],
  ])("answers 400 to %s and changes nothing", async (_label, sign) => {
    const { orderId, intentId } = await placedOrder();
    const raw = eventBody(intentId, (await orderRow(orderId)).totalPaise);
    expect(await webhook(raw, sign(raw))).toEqual({ status: 400, body: { ok: false, code: "INVALID_SIGNATURE" } });
    expect((await orderRow(orderId)).status).toBe("PENDING");
    expect(await webhooksFor(intentId)).toEqual([]);
  });

  it("a replayed event answers 200 and captures nothing a second time", async () => {
    const { orderId, intentId } = await placedOrder();
    const raw = eventBody(intentId, (await orderRow(orderId)).totalPaise);
    expect((await webhook(raw, mockProvider.sign(raw))).body).toEqual({ ok: true, outcome: "applied" });
    expect(await webhook(raw, mockProvider.sign(raw))).toEqual({ status: 200, body: { ok: true, outcome: "duplicate" } });
    expect(await eventsOf(orderId)).toEqual(["PAID", "PENDING"]);
    expect(await topicsOf(orderId)).toEqual(["OrderCreated", "PaymentCaptured"]);
    expect(await webhooksFor(intentId)).toHaveLength(1);
  });

  it("refuses a signed event for another amount", async () => {
    const { orderId, intentId } = await placedOrder();
    const raw = eventBody(intentId, 100);
    expect((await webhook(raw, mockProvider.sign(raw))).body).toMatchObject({ code: "AMOUNT_MISMATCH" });
    expect((await orderRow(orderId)).status).toBe("PENDING");
  });

  it("a late failure cannot undo a capture", async () => {
    const { orderId, intentId } = await placedOrder();
    const total = (await orderRow(orderId)).totalPaise;
    for (const type of ["captured", "failed"]) {
      const raw = eventBody(intentId, total, `payment.${type}`, `evt_${intentId}.${type}`);
      expect((await webhook(raw, mockProvider.sign(raw))).status).toBe(200);
    }
    expect((await orderRow(orderId)).status).toBe("PAID");
    expect(await paymentsOf(orderId)).toMatchObject([{ status: "succeeded" }]);
    expect(await eventsOf(orderId)).toEqual(["PAID", "PENDING"]);
  });

  it("fails closed without a secret", async () => {
    const { intentId, orderId } = await placedOrder();
    const raw = eventBody(intentId, (await orderRow(orderId)).totalPaise);
    const signature = mockProvider.sign(raw);
    vi.stubEnv("MOCK_WEBHOOK_SECRET", "");
    expect((await webhook(raw, signature)).status).toBe(503);
    expect((await orderRow(orderId)).status).toBe("PENDING");
  });
});

describe("the bank's outcomes", () => {
  it("success: PAID, one payment, outbox row, ordered items leave the cart, receipt data is signed", async () => {
    const { b, orderId, intentId } = await placedOrder();
    expect((await pay(b, intentId, "success")).status).toBe(200);
    expect((await orderRow(orderId)).status).toBe("PAID");
    expect(await paymentsOf(orderId)).toMatchObject([{ status: "succeeded" }]);
    expect(await topicsOf(orderId)).toContain("PaymentCaptured");
    expect((await b.call(cartPost, "/api/cart", { op: "view" })).body.items).toEqual([]);
    const view = await readOrder(b, orderId);
    expect(view).toMatchObject({ payUrl: null });
    expect(view.milestones).toHaveLength(4);
    const token = view.verifyUrl!.split("#t=")[1];
    expect((await verifyOrderToken(decodeURIComponent(token))).payload!.orderId).toBe(orderId);
  });

  it("failure: the order is cancelled and the cart is kept for a retry", async () => {
    const { b, orderId, intentId } = await placedOrder();
    await pay(b, intentId, "failure");
    expect(await orderRow(orderId)).toMatchObject({ status: "CANCELLED", cancelReason: "payment_failed" });
    expect(await paymentsOf(orderId)).toMatchObject([{ status: "failed" }]);
    expect(await topicsOf(orderId)).toContain("PaymentFailed");
    expect((await b.call(cartPost, "/api/cart", { op: "view" })).body.items).toEqual(["P04", "P23"]);
    expect((await pay(b, intentId, "success")).body).toMatchObject({ code: "NOT_PAYABLE" });
  });

  it("double tap, even sent twice at once: one order, one payment, one capture", async () => {
    const { b, userId, orderId, intentId } = await placedOrder();
    const both = await Promise.all([pay(b, intentId, "double"), pay(b, intentId, "double")]);
    expect(both.map((r) => r.status).every((code) => code === 200 || code === 409)).toBe(true);
    expect(await paymentsOf(orderId)).toHaveLength(1);
    expect(await eventsOf(orderId)).toEqual(["PAID", "PENDING"]);
    expect(await topicsOf(orderId)).toEqual(["OrderCreated", "PaymentCaptured"]);
    expect(await webhooksFor(intentId)).toHaveLength(1);
    expect(await shop.db.select().from(s.orders).where(eq(s.orders.userId, userId))).toHaveLength(1);
  });

  it("slow bank: the answer comes back at once, the order is paid only when the webhook lands", async () => {
    const queued: (() => Promise<void>)[] = [];
    _setBankTimingForTests(5, (work) => void queued.push(work));
    const { b, orderId, intentId } = await placedOrder();
    expect((await pay(b, intentId, "slow")).status).toBe(200);
    expect((await orderRow(orderId)).status).toBe("PENDING");
    await queued[0]();
    expect((await orderRow(orderId)).status).toBe("PAID");
    expect(SLOW_BANK_MS).toBe(20_000);
    _setBankTimingForTests();
  });
});

describe("expiry", () => {
  const overdue = (id: string) => shop.db.update(s.orders).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(s.orders.id, id));

  it("cancels only unpaid orders past their window", async () => {
    await expirePendingOrders(shop.db as never, new Date(Date.now() + 3_600_000)); // clear earlier tests' orders
    const late = await placedOrder();
    const fresh = await placedOrder();
    const paid = await placedOrder();
    await pay(paid.b, paid.intentId, "success");
    await overdue(late.orderId);
    await overdue(paid.orderId);

    const res = await new Browser(shop.auth).call(jobsPost, "/api/jobs/run", {});
    expect(res.body).toMatchObject({ ok: true, expired: 1, moved: 0 });
    expect(await orderRow(late.orderId)).toMatchObject({ status: "CANCELLED", cancelReason: "payment_expired" });
    expect(await paymentsOf(late.orderId)).toMatchObject([{ status: "failed" }]);
    expect(await topicsOf(late.orderId)).toContain("OrderExpired");
    expect((await orderRow(fresh.orderId)).status).toBe("PENDING");
    expect((await orderRow(paid.orderId)).status).toBe("PAID");
    expect(await expirePendingOrders(shop.db as never)).toEqual([]);
  });

  it("a payment that arrives after the window does not revive the order; the money is marked owed back", async () => {
    const { orderId, intentId } = await placedOrder();
    const total = (await orderRow(orderId)).totalPaise;
    await overdue(orderId);
    const raw = eventBody(intentId, total);
    expect((await webhook(raw, mockProvider.sign(raw))).status).toBe(200);
    expect((await orderRow(orderId)).status).toBe("CANCELLED");
    expect(await paymentsOf(orderId)).toMatchObject([{ status: "refund_due" }]);
  });

  it("leaves seeded demo orders alone, and the jobs button exists only in demo mode", async () => {
    await shop.db.insert(s.orders).values({ id: "ord_seed_x", idempotencyKey: "seed-x", status: "PENDING", totalPaise: 100, expiresAt: new Date("2026-01-01"), source: "seed" });
    expect(await expirePendingOrders(shop.db as never)).not.toContain("ord_seed_x");
    vi.stubEnv("OTP_MODE", "live");
    expect((await new Browser(shop.auth).call(jobsPost, "/api/jobs/run", {})).status).toBe(404);
  });
});

describe("my orders", () => {
  it("lists only this account's orders, with a status", async () => {
    const { b, orderId } = await placedOrder();
    await placedOrder();
    const res = await b.raw(ordersGet, "/api/account/orders", { method: "GET" });
    expect(((await res.json()) as { orders: Json[] }).orders).toMatchObject([{ id: orderId, status: "PENDING", demo: false }]);
  });
});
