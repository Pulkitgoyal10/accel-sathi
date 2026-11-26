// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";
import { getTableName, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { createTestDb } from "../helpers/pg";
import * as s from "../../src/server/db/schema";

let ctx: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  ctx = await createTestDb();
});
afterAll(async () => {
  await ctx.close();
});

const tables = Object.values(s).filter((v) => is(v, PgTable)) as unknown as PgTable[];

describe("migrations", () => {
  it("apply cleanly and create every table", async () => {
    const res = await ctx.client.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = 'public'"
    );
    const have = new Set(res.rows.map((r) => r.tablename));
    for (const t of tables) expect(have.has(getTableName(t))).toBe(true);
    expect(tables.length).toBe(23);
  });

  it("every seedable table has source text default 'live'", () => {
    const noSource = new Set(["sessions", "accounts", "verifications", "webhook_events", "outbox"]);
    for (const t of tables) {
      const cfg = getTableConfig(t);
      if (noSource.has(cfg.name)) continue;
      const col = cfg.columns.find((c) => c.name === "source");
      expect(col, cfg.name).toBeDefined();
      expect(col!.default).toBe("live");
      expect(col!.notNull).toBe(true);
    }
  });

  it("money columns are integer (paise)", () => {
    for (const t of tables) {
      for (const c of getTableConfig(t).columns) {
        if (c.name.endsWith("_paise")) expect(c.getSQLType()).toBe("bigint");
      }
    }
  });
});

describe("UNIQUE constraints", () => {
  it("orders.idempotency_key rejects a duplicate", async () => {
    const row = { id: "o1", idempotencyKey: "k1", totalPaise: 100 };
    await ctx.db.insert(s.orders).values(row);
    await expect(ctx.db.insert(s.orders).values({ ...row, id: "o2" })).rejects.toThrow();
  });

  it("webhook_events.provider_event_id rejects a duplicate", async () => {
    await ctx.db.insert(s.webhookEvents).values({ id: "w1", providerEventId: "evt_1", body: {} });
    await expect(
      ctx.db.insert(s.webhookEvents).values({ id: "w2", providerEventId: "evt_1", body: {} })
    ).rejects.toThrow();
  });
});

describe("one insert/select per table", () => {
  it("round-trips a row in every table", async () => {
    const d = ctx.db;
    await d.insert(s.users).values({ id: "u1", email: "u1@pii.invalid", emailHash: "eh", phoneHash: "ph" });
    await d.insert(s.sessions).values({ id: "se1", userId: "u1", token: "tk", expiresAt: new Date(Date.now() + 1e6) });
    await d.insert(s.accounts).values({ id: "a1", userId: "u1", providerId: "otp", accountId: "x" });
    await d.insert(s.verifications).values({ id: "v1", identifier: "i", value: "v", expiresAt: new Date(Date.now() + 1e6) });
    await d.insert(s.journeyStates).values({ userId: "u1", step: 3, items: [{ id: "P01", qty: 1 }] });
    await d.insert(s.businessProfiles).values({ id: "bp1", userId: "u1", gstinMasked: "27•••••••••1Z5", gstinHash: "gh" });
    await d.insert(s.consents).values({ id: "c1", userId: "u1", purpose: "save_progress", granted: true, version: "1" });
    await d.insert(s.savedQuotes).values({ id: "q1", userId: "u1", quoteTokenHash: "qh", items: [{ id: "p", qty: 1 }], monthlyTotalPaise: 49900, expiresAt: new Date(Date.now() + 1e6) });
    await d.insert(s.carts).values({ id: "ca1", userId: "u1" });
    await d.insert(s.cartItems).values({ id: "ci1", cartId: "ca1", productId: "p", qty: 2 });
    await d.insert(s.orderItems).values({ id: "oi1", orderId: "o1", productId: "p", qty: 1, unitPaise: 100 });
    await d.insert(s.orderEvents).values({ id: "oe1", orderId: "o1", status: "PENDING" });
    await d.insert(s.payments).values({ id: "pay1", orderId: "o1", provider: "mock", intentId: "pi_1", status: "created", amountPaise: 100, method: "upi_qr" });
    await d.insert(s.notifications).values({ id: "n1", userId: "u1", kind: "order", title: "t", body: "b" });
    await d.insert(s.pushSubscriptions).values({ id: "ps1", userId: "u1", endpoint: "https://push.example/1", keys: { p256dh: "x" } });
    await d.insert(s.kycCases).values({ id: "k1", userId: "u1", status: "NEEDS_REVIEW", ruleCodes: ["R1", "R2"] });
    await d.insert(s.handoffs).values({ id: "h1", userId: "u1", reasonCode: "KYC", brief: "brief" });
    await d.insert(s.outbox).values({ id: "ob1", topic: "t", payload: {} });
    await d.insert(s.events).values({ id: "e1", anonId: "anon", name: "view" });
    await d.insert(s.dailyFunnelStats).values({ id: "df1", day: "2026-07-15", stage: "quote", count: 3 });
    await d.insert(s.auditLog).values({ id: "al1", actor: "system", action: "x", prevHash: "0", hash: "h1" });

    for (const t of tables) {
      const res = await d.execute(sql`select count(*)::int as n from ${t}`);
      expect((res.rows[0] as { n: number }).n, getTableName(t)).toBeGreaterThanOrEqual(1);
    }
    const [o] = await d.select().from(s.orders);
    expect(o.source).toBe("live");
    const [k] = await d.select().from(s.kycCases);
    expect(k.ruleCodes).toEqual(["R1", "R2"]);
  });
});
