// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { SignJWT } from "jose";
import { NextRequest } from "next/server";
import { asc, eq } from "drizzle-orm";
import { startShop, Browser, ORIGIN } from "../helpers/shop";
import { POST as jobPost } from "../../src/app/api/jobs/[job]/route";
import { POST as runPost } from "../../src/app/api/jobs/run/route";
import { relayOutbox, LEASE_MS } from "../../src/server/jobs/outboxRelay";
import { progressOrders } from "../../src/server/jobs/progressOrders";
import { runRetention } from "../../src/server/jobs/retention";
import { handleOutboxMessage } from "../../src/server/jobs/handlers";
import { jobsBaseUrl } from "../../src/server/jobs/qstash";
import { orderTimeline } from "../../src/server/orders/milestones";
import { createOrder } from "../../src/server/orders/createOrder";
import { applyWebhook } from "../../src/server/payments/settle";
import { ensureIntent } from "../../src/server/payments/intents";
import { dueSteps } from "../../src/domain/progress";
import { _resetDemandMemory, _rawMemoryFeed } from "../../src/server/demandSignal";
import * as s from "../../src/server/db/schema";
import { verifyQuoteToken } from "../../src/server/tokens";
import { signedQuoteFor } from "../helpers/signedQuote";

const KEY = "sig_current_test_key_000000000000";
const NEXT_KEY = "sig_next_test_key_000000000000000";

let shop: Awaited<ReturnType<typeof startShop>>;
beforeEach(async () => {
  shop = await startShop();
  vi.stubEnv("QSTASH_CURRENT_SIGNING_KEY", KEY);
  vi.stubEnv("QSTASH_NEXT_SIGNING_KEY", NEXT_KEY);
  vi.stubEnv("QSTASH_TOKEN", "");
  _resetDemandMemory();
});
afterEach(async () => shop.stop());

/** A signature shaped as QStash signs: HS256 over the URL (sub) and a hash of the body. */
function sign(path: string, body: string, key = KEY) {
  return new SignJWT({ body: createHash("sha256").update(body).digest("base64url") })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer("Upstash")
    .setSubject(`https://app.example.test${path}`)
    .setIssuedAt()
    .setNotBefore("0s")
    .setExpirationTime("5m")
    .setJti("jwt_test")
    .sign(new TextEncoder().encode(key));
}

async function callJob(job: string, signature?: string, body = "{}") {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (signature) headers["upstash-signature"] = signature;
  const res = await jobPost(new NextRequest(`${ORIGIN}/api/jobs/${job}`, { method: "POST", headers, body }), { params: Promise.resolve({ job }) });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

async function placeOrder(userId: string, now = new Date(), productId = "P04") {
  const result = await createOrder(shop.db as never, {
    userId,
    idempotencyKey: `key-${Math.random()}`,
    requestHash: "h",
    quote: (await verifyQuoteToken((await signedQuoteFor([productId])).quoteToken)).payload!,
    billing: "monthly",
    paymentMethod: "upi_qr",
    install: null,
    orderDate: "2026-07-15",
    now,
  });
  if (!result.ok) throw new Error(result.code);
  return result.order;
}

async function pay(order: Awaited<ReturnType<typeof placeOrder>>, now = new Date()) {
  const { intentId } = await ensureIntent(shop.db as never, order, "upi_qr");
  expect(await applyWebhook(shop.db as never, { id: `evt_${intentId}`, type: "payment.captured", intentId, amountPaise: order.totalPaise }, now)).toBe("applied");
}

const statusOf = async (id: string) => (await shop.db.select().from(s.orders).where(eq(s.orders.id, id)))[0].status;
const kinds = async () => (await shop.db.select().from(s.notifications).orderBy(asc(s.notifications.createdAt), asc(s.notifications.kind))).map((n) => n.kind).sort();

describe("job routes", () => {
  it("rejects unsigned, wrongly signed, tampered and cross-job calls with 401", async () => {
    for (const job of ["outbox-relay", "expire-pending", "progress-orders", "rollups", "retention", "nope"]) {
      expect((await callJob(job)).status).toBe(401);
    }
    expect((await callJob("outbox-relay", "not.a.signature")).status).toBe(401);
    expect((await callJob("outbox-relay", await sign("/api/jobs/outbox-relay", "{}", "someone-elses-key-0000000000000000"))).status).toBe(401);
    expect((await callJob("outbox-relay", await sign("/api/jobs/outbox-relay", "{}"), '{"x":1}')).status).toBe(401);
    expect((await callJob("retention", await sign("/api/jobs/outbox-relay", "{}"))).status).toBe(401);
  });

  it("accepts a correctly signed call with either key", async () => {
    expect((await callJob("outbox-relay", await sign("/api/jobs/outbox-relay", "{}"))).status).toBe(200);
    expect((await callJob("rollups", await sign("/api/jobs/rollups", "{}", NEXT_KEY))).status).toBe(200);
    expect((await callJob("nope", await sign("/api/jobs/nope", "{}"))).status).toBe(404);
  });

  it("refuses everything when the signing keys are not configured", async () => {
    vi.stubEnv("QSTASH_CURRENT_SIGNING_KEY", "");
    expect((await callJob("outbox-relay", await sign("/api/jobs/outbox-relay", "{}"))).status).toBe(401);
  });

  it("only publishes to a public https address", () => {
    expect(jobsBaseUrl({})).toBeNull();
    expect(jobsBaseUrl({ JOBS_BASE_URL: "http://localhost:3000" })).toBeNull();
    expect(jobsBaseUrl({ JOBS_BASE_URL: "https://localhost:3000" })).toBeNull();
    expect(jobsBaseUrl({ VERCEL_URL: "x.vercel.app" })).toBe("https://x.vercel.app");
  });
});

describe("outbox relay", () => {
  it("processes each row exactly once with two relays at once, and does not recount demand", async () => {
    const userId = await new Browser(shop.auth).signIn();
    for (let i = 0; i < 5; i++) await placeOrder(userId);
    const seen: string[] = [];
    const handle: typeof handleOutboxMessage = async (db, message, now) => {
      seen.push(message.id);
      await handleOutboxMessage(db, message, now);
    };
    const [a, b] = await Promise.all([relayOutbox(shop.db as never, new Date(), handle), relayOutbox(shop.db as never, new Date(), handle)]);
    expect(a.published + b.published).toBe(5);
    expect(new Set(seen).size).toBe(5);
    expect(seen).toHaveLength(5);
    expect(await kinds()).toEqual(Array(5).fill("order_placed"));
    expect((await relayOutbox(shop.db as never)).published).toBe(0);
    expect(_rawMemoryFeed()).toHaveLength(0);
  });

  it("retries a failed row, and re-running a handled row writes nothing twice", async () => {
    const userId = await new Browser(shop.auth).signIn();
    await placeOrder(userId);
    const failed = await relayOutbox(shop.db as never, new Date(), async () => {
      throw new Error("boom");
    });
    expect(failed).toEqual({ published: 0, failed: 1 });
    expect((await relayOutbox(shop.db as never)).published).toBe(1);
    const [row] = await shop.db.select().from(s.outbox);
    await handleOutboxMessage(shop.db as never, row, new Date());
    expect(await kinds()).toEqual(["order_placed"]);
  });

  it("takes over rows a dead relay left claimed, only after the lease", async () => {
    const userId = await new Browser(shop.auth).signIn();
    await placeOrder(userId);
    const claimedAt = new Date();
    await shop.db.update(s.outbox).set({ claimedAt });
    expect((await relayOutbox(shop.db as never, new Date(claimedAt.getTime() + 1000))).published).toBe(0);
    expect((await relayOutbox(shop.db as never, new Date(claimedAt.getTime() + LEASE_MS + 1000))).published).toBe(1);
  });
});

describe("order progression", () => {
  it("follows the tracker timeline on the simulated clock", async () => {
    const userId = await new Browser(shop.auth).signIn();
    const paidAt = new Date();
    const order = await placeOrder(userId, paidAt, "P01"); // 5 install days
    await pay(order, paidAt);
    const timeline = orderTimeline((await shop.db.select().from(s.orders))[0].details, order.items);
    const offset = (id: string) => timeline.find((m) => m.stageId === id)!.dayOffset;
    const day = 1000;
    const at = (days: number) => ({ now: new Date(paidAt.getTime() + days * day), simDayMs: day });

    expect((await progressOrders(shop.db as never, at(offset("docs_verified") - 0.5))).moved).toBe(0);
    await progressOrders(shop.db as never, at(offset("docs_verified")));
    expect(await statusOf(order.id)).toBe("CONFIRMED");
    await progressOrders(shop.db as never, at(offset("install_booked")));
    expect(await statusOf(order.id)).toBe("INSTALLING");
    await progressOrders(shop.db as never, at(offset("line_live") - 0.5));
    expect(await statusOf(order.id)).toBe("INSTALLING");
    // Two runs at once move it once.
    await Promise.all([progressOrders(shop.db as never, at(offset("line_live"))), progressOrders(shop.db as never, at(offset("line_live")))]);
    expect(await statusOf(order.id)).toBe("LIVE");

    const events = await shop.db.select().from(s.orderEvents).orderBy(asc(s.orderEvents.at));
    expect(events.map((e) => e.status)).toEqual(["PENDING", "PAID", "CONFIRMED", "INSTALLING", "LIVE"]);
    expect(events.slice(2).every((e) => e.eventSource === "sim")).toBe(true);
    await relayOutbox(shop.db as never);
    expect(await kinds()).toEqual(["docs_verified", "install_booked", "line_live", "order_placed", "payment_received"]);
  });

  it("never moves an unpaid order or a seeded one", async () => {
    const userId = await new Browser(shop.auth).signIn();
    const unpaid = await placeOrder(userId);
    const seeded = await placeOrder(userId);
    await pay(seeded);
    await shop.db.update(s.orders).set({ source: "seed" }).where(eq(s.orders.id, seeded.id));
    expect((await progressOrders(shop.db as never, { now: new Date(Date.now() + 1e9) })).moved).toBe(0);
    expect(await statusOf(unpaid.id)).toBe("PENDING");
  });

  it("Run jobs now moves only the signed-in visitor's own orders, one step", async () => {
    const mine = new Browser(shop.auth);
    const myOrder = await placeOrder(await mine.signIn());
    const otherOrder = await placeOrder(await new Browser(shop.auth).signIn());
    await pay(myOrder);
    await pay(otherOrder);
    expect((await new Browser(shop.auth).call(runPost, "/api/jobs/run", {})).body.moved).toBe(0);
    const res = await mine.call(runPost, "/api/jobs/run", {});
    expect(res.body.moved).toBe(1);
    expect(await statusOf(myOrder.id)).toBe("CONFIRMED");
    expect(await statusOf(otherOrder.id)).toBe("PAID");
    expect(await kinds()).toContain("docs_verified");
  });

  it("dueSteps stops at the first step that is not due", () => {
    const timeline = [{ stageId: "docs_verified", dayOffset: 1 }, { stageId: "install_booked", dayOffset: 2 }, { stageId: "line_live", dayOffset: 5 }];
    const paid = new Date(0);
    expect(dueSteps("PAID", timeline, paid, new Date(3000), 1000).map((x) => x.to)).toEqual(["CONFIRMED", "INSTALLING"]);
    expect(dueSteps("PENDING", timeline, paid, new Date(1e9), 1000)).toEqual([]);
    expect(dueSteps("LIVE", timeline, paid, new Date(1e9), 1000)).toEqual([]);
  });
});

describe("retention", () => {
  it("deletes only idle anonymous users", async () => {
    const now = new Date("2026-11-27T00:00:00Z");
    const old = new Date("2026-10-01T00:00:00Z");
    const recent = new Date("2026-11-20T00:00:00Z");
    const user = (id: string, isAnonymous: boolean, updatedAt: Date, source = "live") => ({ id, email: `${id}@pii.invalid`, isAnonymous, createdAt: old, updatedAt, source });
    await shop.db.insert(s.users).values([
      user("idle_anon", true, old),
      user("recent_anon", true, recent),
      user("anon_with_session", true, old),
      user("idle_account", false, old),
      user("seed_anon", true, old, "seed"),
    ]);
    await shop.db.insert(s.sessions).values({ id: "ses1", userId: "anon_with_session", token: "t1", expiresAt: now, createdAt: old, updatedAt: recent });
    expect(await runRetention(shop.db as never, now)).toEqual({ deleted: 1 });
    const left = (await shop.db.select({ id: s.users.id }).from(s.users)).map((u) => u.id).sort();
    expect(left).toEqual(["anon_with_session", "idle_account", "recent_anon", "seed_anon"]);
  });
});
