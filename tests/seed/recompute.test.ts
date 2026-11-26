// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { recomputeFromQuoteToken, toQuoteProfile } from "../../src/server/quoteIntegrity";
import { openQuote } from "../../src/server/quotes/savedQuotes";
import { TEST_PII_KEY } from "../helpers/pg";
import { seedFresh, rowsOf, type Seeded } from "./helpers";

let s: Seeded;
beforeAll(async () => {
  s = await seedFresh(0.05, false);
}, 120_000);
afterAll(() => s?.close());

type Row = Record<string, unknown>;

/** Re-derives a profile from the stored business_profiles row only (what the app would have). */
const profileOf = (p: Row) =>
  toQuoteProfile({
    cityTier: Number(p.city_tier),
    employeeCount: Number(p.employees),
    numSites: Number(p.sites),
    hasGstin: Boolean(p.has_gstin),
    gstinStatus: (p.gstin_status as string | null) ?? null,
    segment: p.segment as string,
  });

describe("seeded prices are always recomputed, never seeded", () => {
  it("every order's items and total recompute from the catalogue + rules", async () => {
    const orders = await rowsOf(s, "select o.id as oid, o.total_paise, p.segment, p.city_tier, p.employees, p.sites, p.has_gstin, p.gstin_status from orders o join business_profiles p on p.user_id = o.user_id");
    const items = await rowsOf(s, "select order_id, product_id, qty, unit_paise from order_items");
    const byOrder = new Map<string, Row[]>();
    for (const i of items) byOrder.set(String(i.order_id), [...(byOrder.get(String(i.order_id)) ?? []), i]);
    expect(orders.length).toBe(s.world.orders.length);

    for (const o of orders) {
      const stored = byOrder.get(String(o.oid))!;
      const r = recomputeFromQuoteToken({
        profile: profileOf(o),
        items: stored.map((i) => ({ id: String(i.product_id), qty: Number(i.qty) })),
        monthlyTotalInr: 0,
        oneTimeSetupInr: 0,
        contractMonths: 0,
      });
      expect(r.bundle.held, String(o.oid)).toHaveLength(0);
      expect(Math.round((r.quote.monthlyTotalInr + r.quote.oneTimeSetupInr) * 100), String(o.oid)).toBe(Number(o.total_paise));
      const got = r.bundle.items.map((i) => `${i.productId}x${i.quantity}@${Math.round(i.unitPriceInr * 100)}`).sort();
      expect(got).toEqual(stored.map((i) => `${i.product_id}x${i.qty}@${i.unit_paise}`).sort());
      // And the order passes the same equality check /api/verify uses.
      const check = recomputeFromQuoteToken({
        profile: profileOf(o),
        items: stored.map((i) => ({ id: String(i.product_id), qty: Number(i.qty) })),
        monthlyTotalInr: r.quote.monthlyTotalInr,
        oneTimeSetupInr: r.quote.oneTimeSetupInr,
        contractMonths: r.quote.contractMonths,
      });
      expect(check.matches, String(o.oid)).toBe(true);
    }
  });

  it("every saved quote's monthly total recomputes too", async () => {
    const quotes = await rowsOf(s, "select q.id as qid, q.items, q.monthly_total_paise, p.segment, p.city_tier, p.employees, p.sites, p.has_gstin, p.gstin_status from saved_quotes q join business_profiles p on p.user_id = q.user_id");
    expect(quotes.length).toBe(s.world.savedQuotes.length);
    for (const q of quotes) {
      const items = q.items as { id: string; qty: number }[];
      const r = recomputeFromQuoteToken({ profile: profileOf(q), items, monthlyTotalInr: 0, oneTimeSetupInr: 0, contractMonths: 0 });
      expect(Math.round(r.quote.monthlyTotalInr * 100), String(q.qid)).toBe(Number(q.monthly_total_paise));
    }
  });

  it("order payments carry the recomputed total", async () => {
    const bad = await rowsOf(s, "select p.id from payments p join orders o on o.id = p.order_id where p.amount_paise <> o.total_paise");
    expect(bad).toHaveLength(0);
  });
});

describe("seeded saved quotes reopen like live ones (V3b)", () => {
  it("every unexpired demo quote is genuine and matches under the seed key", async () => {
    const rows = await rowsOf(s, "select id, user_id from saved_quotes where status = 'ACTIVE' order by id limit 40");
    expect(rows.length).toBeGreaterThan(5);
    for (const r of rows) {
      const opened = await openQuote(s.pg.db as never, String(r.user_id), String(r.id), "seed-test", TEST_PII_KEY);
      expect(opened, String(r.id)).toMatchObject({ genuine: true, matches: true });
    }
  });
});
