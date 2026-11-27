// @vitest-environment node
/** V10a: only a reviewer sees or acts; actions write the audit chain and notifications; KPIs are SQL counts. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { sql } from "drizzle-orm";
import { Browser, ORIGIN, startShop } from "../helpers/shop";
import * as s from "../../src/server/db/schema";
import { _resetMemoryRateLimits } from "../../src/server/ratelimit";
import { _resetTemplateCache } from "../../src/server/notifications/templates";
import { _resetCacheForTests } from "../../src/server/cache";
import { GET as opsGet, POST as opsPost } from "../../src/app/api/console/ops/route";
import { GET as verifyGet } from "../../src/app/api/audit/verify/route";

let shop: Awaited<ReturnType<typeof startShop>>;
let reviewer: Browser;
let owner: { browser: Browser; userId: string };
const old = new Date(Date.now() - 3_600_000);

beforeAll(async () => {
  shop = await startShop();
  reviewer = new Browser(shop.auth);
  const reviewerId = await reviewer.signIn("reviewer@example.test");
  await shop.db.update(s.users).set({ role: "reviewer" }).where(sql`id = ${reviewerId}`);
  const browser = new Browser(shop.auth);
  owner = { browser, userId: await browser.signIn("owner@example.test") };
  const details = { profile: { segment: "micro" } };
  await shop.db.insert(s.orders).values([
    { id: "ord_stuck", userId: owner.userId, idempotencyKey: "k1", status: "PENDING", totalPaise: 99900, details, createdAt: old },
    { id: "ord_fresh", userId: owner.userId, idempotencyKey: "k2", status: "PENDING", totalPaise: 99900, details, createdAt: new Date() },
    { id: "ord_failed", userId: owner.userId, idempotencyKey: "k3", status: "CANCELLED", totalPaise: 149900, details: { profile: { segment: "mfg" } }, createdAt: old },
  ]);
  await shop.db.insert(s.payments).values({ id: "pay_1", orderId: "ord_failed", provider: "mock", intentId: "pi_1", status: "failed", amountPaise: 149900, method: "upi_id" });
  await shop.db.insert(s.handoffs).values({ id: "hof_a", userId: owner.userId, reasonCode: "PRICE_QUESTION", brief: "Asked about yearly billing.", status: "OPEN" });
}, 60_000);
afterAll(async () => {
  await shop.stop();
});
beforeEach(() => {
  _resetMemoryRateLimits();
  _resetTemplateCache();
  _resetCacheForTests();
  vi.stubEnv("MONGODB_URI", "");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
});

const get = async (b: Browser, query = "") => {
  const res = await opsGet(new NextRequest(`${ORIGIN}/api/console/ops${query}`, { headers: b.headers() }));
  return { status: res.status, body: await res.json() };
};
const act = (b: Browser, action: string, id: string) => b.call(opsPost, "/api/console/ops", { action, id });
const audit = () => shop.db.select().from(s.auditLog);
const notices = () => shop.db.select().from(s.notifications);
const count = async (table: string, where = "true") =>
  ((await shop.db.execute(sql.raw(`select count(*)::int as n from ${table} where ${where}`))) as unknown as { rows: { n: number }[] }).rows[0].n;

describe("console operations", () => {
  it("gives guests and ordinary users nothing, and lets neither act", async () => {
    for (const b of [new Browser(shop.auth), owner.browser]) {
      expect((await get(b)).status).toBe(404);
      for (const [action, id] of [["claim", "hof_a"], ["retry_link", "pay_1"]]) {
        expect((await act(b, action, id)).status).toBe(404);
      }
    }
    expect(await audit()).toHaveLength(0);
    expect((await notices()).filter((n) => n.kind === "payment_failed")).toHaveLength(0);
  });

  it("shows KPI tiles equal to plain SQL counts", async () => {
    const { body } = await get(reviewer);
    expect(body.kpis).toEqual({
      openHandoffs: await count("handoffs", "status = 'OPEN'"),
      claimedHandoffs: await count("handoffs", "status = 'CLAIMED'"),
      orders: await count("orders"),
      stuckPending: 1,
      failedPayments: await count("payments", "status = 'failed'"),
      reviewCases: await count("kyc_cases", "status = 'NEEDS_REVIEW'"),
    });
  });

  it("filters orders by status and business type, with stuck ones first and no identity", async () => {
    const all = await get(reviewer);
    expect(all.body.orders[0]).toMatchObject({ id: "ord_stuck", stuck: true });
    expect((await get(reviewer, "?status=PENDING")).body.orders.map((o: { id: string }) => o.id)).toEqual(["ord_stuck", "ord_fresh"]);
    expect((await get(reviewer, "?segment=mfg")).body.orders.map((o: { id: string }) => o.id)).toEqual(["ord_failed"]);
    expect((await get(reviewer, "?status=BOGUS")).status).toBe(400);
    expect(JSON.stringify(all.body)).not.toContain(owner.userId);
  });

  it("claims then resolves a hand-off, once each, with an audit entry and a notice", async () => {
    expect((await act(reviewer, "resolve", "hof_a")).status).toBe(409); // not claimed yet
    expect((await act(reviewer, "claim", "hof_a")).status).toBe(200);
    expect((await act(reviewer, "claim", "hof_a")).status).toBe(409);
    expect((await act(reviewer, "resolve", "hof_a")).status).toBe(200);
    expect((await audit()).map((a) => a.action).sort()).toEqual(["handoff.claim", "handoff.resolve"]);
    expect((await notices()).filter((n) => n.kind === "handoff_closed" && n.userId === owner.userId)).toHaveLength(1);
  });

  it("sends one retry link per failed order, audited, and the KPI cache is refreshed", async () => {
    expect((await act(reviewer, "retry_link", "pay_1")).status).toBe(200);
    expect((await act(reviewer, "retry_link", "pay_1")).status).toBe(409);
    const sent = (await notices()).filter((n) => n.kind === "payment_failed");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ userId: owner.userId, link: "/checkout" });
    expect((await audit()).filter((a) => a.action === "payment.retry_link")).toHaveLength(1);
    expect((await get(reviewer)).body.failures[0].sent).toBe(true);
    const check = await verifyGet(new NextRequest(`${ORIGIN}/api/audit/verify`, { headers: reviewer.headers() }));
    expect(await check.json()).toMatchObject({ intact: true });
  });
});
