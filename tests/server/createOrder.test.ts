// @vitest-environment node
/** V4b: checkout and createOrder through the real routes, Better Auth and PGlite. */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { sql } from "drizzle-orm";
import * as s from "../../src/server/db/schema";
import { Browser, startShop, type Json } from "../helpers/shop";
import { _resetMemoryRateLimits } from "../../src/server/ratelimit";
import { _setRedisForTests } from "../../src/server/redis";
import { verifyOrderToken } from "../../src/server/tokens";
import { priceCart } from "../../src/domain/cart";
import { GUEST_FLOOR_PROFILE } from "../../src/domain/productPage";
import { getCatalogue } from "../../src/server/data";
import { POST as reviewPost } from "../../src/app/api/checkout/review/route";
import { POST as consentPost } from "../../src/app/api/consent/route";
import { POST as orderPost } from "../../src/app/api/order/route";
import { GET as orderGet } from "../../src/app/api/account/orders/[id]/route";
import { POST as exportPost } from "../../src/app/api/account/export/route";

let shop: Awaited<ReturnType<typeof startShop>>;
beforeAll(async () => {
  shop = await startShop();
}, 60_000);
afterAll(async () => {
  _setRedisForTests(undefined);
  await shop.stop();
});
beforeEach(() => {
  _resetMemoryRateLimits();
  _setRedisForTests(null);
});

const PURPOSES = ["advisor", "kyc", "order_tracking"];
const INSTALL = { city: "Indore", area: "Main Market" };
const CART = ["P04", "P23"];
const expected = priceCart(CART, GUEST_FLOOR_PROFILE, getCatalogue())!.quote;

async function readyToOrder(b = new Browser(shop.auth), signIn = true) {
  const userId = signIn ? await b.signIn() : "";
  await b.addToCart(...CART);
  const review = await b.call(reviewPost, "/api/checkout/review", {});
  const consent = await b.call(consentPost, "/api/consent", { purposes: PURPOSES, checkboxes: Object.fromEntries(PURPOSES.map((p) => [p, true])) });
  const body: Json = { consentToken: consent.body.consentToken, quoteToken: review.body.quoteToken, paymentMethod: "upi_qr", install: INSTALL };
  return { b, userId, review, body };
}
const place = (b: Browser, body: Json, key: string = randomUUID()) => b.call(orderPost, "/api/order", body, { "idempotency-key": key });

const ordersOf = (userId: string) => shop.db.select().from(s.orders).where(eq(s.orders.userId, userId));
const outboxFor = async (orderId: string) => (await shop.db.select().from(s.outbox)).filter((r) => (r.payload as { orderId: string }).orderId === orderId);
const count = async (table: typeof s.orders | typeof s.orderItems | typeof s.orderEvents | typeof s.outbox) => (await shop.db.select().from(table)).length;

describe("checkout review", () => {
  it("needs an account", async () => {
    const guest = new Browser(shop.auth);
    expect((await guest.call(reviewPost, "/api/checkout/review", {})).status).toBe(401);
  });

  it("prices the account's cart and signs a quote for it", async () => {
    const { review } = await readyToOrder();
    expect((review.body.cart as { priced: { monthlyTotalInr: number } }).priced.monthlyTotalInr).toBe(expected.monthlyTotalInr);
    expect(review.body.quoteToken).toBeTruthy();
  });
});

describe("createOrder", () => {
  it("writes a PENDING order, its items, its event and the outbox row, expiring in 15 minutes", async () => {
    const { b, userId, body } = await readyToOrder();
    const before = Date.now();
    const res = await place(b, body);
    expect(res.body).toMatchObject({ ok: true, stored: true, status: "PENDING", monthlyTotalInr: expected.monthlyTotalInr });

    const [order, ...rest] = await ordersOf(userId);
    expect(rest).toEqual([]);
    expect(order).toMatchObject({ status: "PENDING", totalPaise: (expected.monthlyTotalInr + expected.oneTimeSetupInr) * 100, source: "live" });
    expect(order.expiresAt!.getTime() - before).toBeGreaterThan(14 * 60_000);
    expect(order.expiresAt!.getTime() - before).toBeLessThanOrEqual(15 * 60_000 + 5_000);
    expect((await shop.db.select().from(s.orderItems).where(eq(s.orderItems.orderId, order.id))).map((i) => i.productId).sort()).toEqual(CART);
    expect((await shop.db.select().from(s.orderEvents).where(eq(s.orderEvents.orderId, order.id))).map((e) => e.status)).toEqual(["PENDING"]);
    expect(await outboxFor(order.id)).toMatchObject([{ topic: "OrderCreated", publishedAt: null }]);
    // The signed order token still works for /verify and the tracker.
    const token = await verifyOrderToken(String(res.body.orderToken));
    expect(token.payload).toMatchObject({ orderId: order.id, monthlyTotalInr: expected.monthlyTotalInr });
    // The order has its consent in the ledger.
    const ledger = await shop.db.select().from(s.consents).where(and(eq(s.consents.userId, userId), eq(s.consents.purpose, "order_processing")));
    expect(ledger).toHaveLength(1);
  });

  it("stores the recomputed total even if the client sends ₹1", async () => {
    const { b, userId, body } = await readyToOrder();
    const res = await place(b, { ...body, totalPaise: 100, monthlyTotalInr: 1, total: 1, price: 1, items: [{ id: "P04", qty: 1, unitPaise: 100 }] });
    expect(res.status).toBe(200);
    const [order] = await ordersOf(userId);
    expect(order.totalPaise).toBe((expected.monthlyTotalInr + expected.oneTimeSetupInr) * 100);
  });

  it("yearly billing charges the year the rules computed, plus setup", async () => {
    const { b, userId, body } = await readyToOrder();
    await place(b, { ...body, yearly: true });
    expect((await ordersOf(userId))[0].totalPaise).toBe((expected.yearlyPlan.annualTotalInr + expected.oneTimeSetupInr) * 100);
  });

  it("two parallel requests with one key make one order", async () => {
    const { b, userId, body } = await readyToOrder();
    const key = randomUUID();
    const before = await count(s.outbox);
    const both = await Promise.all([place(b, body, key), place(b, body, key)]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(both[0].body.orderId).toBe(both[1].body.orderId);
    expect(both.filter((r) => r.headers.get("idempotent-replay") === "true")).toHaveLength(1);
    expect(await ordersOf(userId)).toHaveLength(1);
    expect(await count(s.outbox)).toBe(before + 1);
  });

  it("the same key with a different body is refused with 409, and makes nothing", async () => {
    const { b, userId, body } = await readyToOrder();
    const key = randomUUID();
    await place(b, body, key);
    const res = await place(b, { ...body, yearly: true }, key);
    expect([res.status, res.body.code]).toEqual([409, "IDEMPOTENCY_KEY_REUSED"]);
    expect(await ordersOf(userId)).toHaveLength(1);
  });

  it("the raw key is not stored, and another account using it gets its own order", async () => {
    const one = await readyToOrder();
    const two = await readyToOrder();
    const key = randomUUID();
    const a = await place(one.b, one.body, key);
    const c = await place(two.b, two.body, key);
    expect(c.status).toBe(200);
    expect(c.body.orderId).not.toBe(a.body.orderId);
    expect((await ordersOf(one.userId))[0].idempotencyKey).not.toContain(key);
  });

  it("if the outbox row cannot be written, no order, item or event is written either", async () => {
    const { b, userId, body } = await readyToOrder();
    const before = await Promise.all([count(s.orders), count(s.orderItems), count(s.orderEvents), count(s.outbox)]);
    await shop.db.execute(sql`create function refuse_outbox() returns trigger language plpgsql as $$ begin raise exception 'outbox refused'; end $$`);
    await shop.db.execute(sql`create trigger refuse_outbox before insert on outbox for each row execute function refuse_outbox()`);
    try {
      const res = await place(b, body);
      expect([res.status, res.body.code]).toEqual([503, "ORDER_UNAVAILABLE"]);
    } finally {
      await shop.db.execute(sql`drop trigger refuse_outbox on outbox`);
      await shop.db.execute(sql`drop function refuse_outbox`);
    }
    expect(await Promise.all([count(s.orders), count(s.orderItems), count(s.orderEvents), count(s.outbox)])).toEqual(before);
    expect(await ordersOf(userId)).toEqual([]);
  });

  it("another account, or a guest, cannot read the order", async () => {
    const { b, body } = await readyToOrder();
    const id = String((await place(b, body)).body.orderId);
    const read = (who: Browser, orderId: string) =>
      who.raw((r) => orderGet(r, { params: Promise.resolve({ id: orderId }) }), `/api/account/orders/${orderId}`, { method: "GET" });
    const mine = await read(b, id);
    expect(((await mine.json()) as { order: { install: unknown } }).order.install).toEqual(INSTALL);

    const other = new Browser(shop.auth);
    await other.signIn();
    const theirs = await read(other, id);
    const madeUp = await read(other, "ORD-2026-00000000");
    expect(theirs.status).toBe(404);
    expect(await theirs.text()).toBe(await madeUp.text());
    expect((await read(new Browser(shop.auth), id)).status).toBe(401);
  });

  it("the export shows the order with its install city and area", async () => {
    const { b, body } = await readyToOrder();
    await place(b, body);
    const exported = await b.call(exportPost, "/api/account/export", {});
    expect((exported.body.orders as Json[])[0]).toMatchObject({ billing: "monthly", install: INSTALL });
  });

  it.each([
    ["a phone number in the area", { city: "Indore", area: "Call 9876543210" }],
    ["an unlisted shape of city", { city: "123", area: "Main Market" }],
  ])("refuses %s", async (_label, install) => {
    const { b, userId, body } = await readyToOrder();
    expect((await place(b, { ...body, install })).status).toBe(400);
    expect(await ordersOf(userId)).toEqual([]);
  });
});

describe("the guest journey order is unchanged", () => {
  it("is a signed token only: nothing reaches Postgres", async () => {
    const { b, body } = await readyToOrder(new Browser(shop.auth), false).then(async (r) => {
      // A guest has no checkout review; the journey gets its quote from /api/quote.
      const { POST: quotePost } = await import("../../src/app/api/quote/route");
      const quoted = await r.b.call(quotePost, "/api/quote", { profile: { cityTier: 2, employeeCount: 1, numSites: 1, hasGstin: false }, needs: { productIds: CART } });
      return { b: r.b, body: { consentToken: r.body.consentToken, quoteToken: quoted.body.quoteToken } as Json };
    });
    const before = await count(s.orders);
    const res = await place(b, body);
    expect(res.body).toMatchObject({ ok: true });
    expect(res.body).not.toHaveProperty("stored");
    expect(await count(s.orders)).toBe(before);
  });

  it("a checkout request without an account is refused, never silently unstored", async () => {
    const { b, body } = await readyToOrder();
    b.jar.clear();
    const res = await place(b, body);
    expect([res.status, res.body.code]).toEqual([401, "SIGN_IN_REQUIRED"]);
  });
});
