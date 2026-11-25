// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildWorld } from "../../scripts/seed/world";
import { seedFresh, rowsOf, testConfig, type Seeded } from "./helpers";

/** Exact counts from plan/v2/MOCK_DATA_SPEC.md (bold in the spec): within +/-2%, or one row at small scale. */
const within = (actual: number, expected: number, pct = 2) => Math.abs(actual - expected) <= Math.max(1, (expected * pct) / 100);
/** Counts the spec marks with "about": they come from the data rules, so allow +/-25%. */
const about = (actual: number, expected: number) => Math.abs(actual - expected) <= expected * 0.25;

describe("counts at full scale (in memory)", () => {
  const w = buildWorld(testConfig(1));
  it.each([
    ["business_profiles", () => w.businessProfiles.length, 2000],
    ["users", () => w.users.length, 2000],
    ["registered users", () => w.users.filter((u) => !u.isAnonymous).length, 600],
    ["anonymous users", () => w.users.filter((u) => u.isAnonymous).length, 1400],
    ["saved_quotes", () => w.savedQuotes.length, 1800],
    ["orders", () => w.orders.length, 3000],
    ["kyc_cases", () => w.kycCases.length, 400],
    ["handoffs", () => w.handoffs.length, 150],
    ["product_content", () => w.mongo.productContent.length, 25],
    ["reviews", () => w.mongo.productContent.reduce((a, p) => a + p.reviews.length, 0), 150],
    ["doc_extractions", () => w.mongo.docExtractions.length, 400],
    ["offers", () => w.mongo.offers.length, 8],
    ["nudge_rules", () => w.mongo.nudgeRules.length, 10],
    ["notification_templates", () => w.mongo.notificationTemplates.length, 20],
    ["sim_runs", () => w.mongo.simRuns.length, 1],
    ["consents", () => w.consents.length, 1500],
  ])("%s is within 2%% of the spec", (_n, get, expected) => {
    expect(within(get(), expected)).toBe(true);
  });

  it.each([
    ["order_items", () => w.orderItems.length, 9000],
    ["order_events", () => w.orderEvents.length, 14000],
    ["payments", () => w.payments.length, 3400],
    ["notifications", () => w.notifications.length, 8000],
    ["events", () => w.events.length, 60000],
    ["audit_log", () => w.auditLog.length, 500],
  ])("%s is near the spec's approximate figure", (_n, get, expected) => {
    expect(about(get(), expected)).toBe(true);
  });

  it("gives every persona the documented shape", () => {
    const byKey = (k: string) => w.profiles.find((p) => p.persona === k)!;
    const ramesh = byKey("ramesh");
    expect(w.orders.filter((o) => o.userId === ramesh.userId)).toHaveLength(0);
    expect(w.savedQuotes.filter((q) => q.userId === ramesh.userId)).toHaveLength(1);
    const kavya = byKey("kavya");
    const kOrders = w.orders.filter((o) => o.userId === kavya.userId);
    expect(kOrders.map((o) => o.status)).toEqual(["LIVE"]);
    const kNotes = w.notifications.filter((n) => n.userId === kavya.userId);
    expect(kNotes).toHaveLength(2);
    expect(kNotes.every((n) => n.readAt === null)).toBe(true);
    expect(w.kycCases.find((c) => c.userId === byKey("gurpreet").userId)?.status).toBe("NEEDS_REVIEW");
    const anita = w.orders.find((o) => o.userId === byKey("anita").userId)!;
    expect(anita.status).toBe("PENDING");
    expect(w.payments.find((p) => p.orderId === anita.id)?.status).toBe("failed");
    expect(w.users.find((u) => u.id === byKey("arjun").userId)?.role).toBe("reviewer");
  });
});

describe("rows written to the databases (scale 0.05)", () => {
  let s: Seeded;
  beforeAll(async () => {
    s = await seedFresh();
  }, 120_000);
  afterAll(() => s?.close());

  it("Postgres has exactly what the world built", async () => {
    const n = async (t: string) => Number((await rowsOf(s, `select count(*)::int as n from ${t}`))[0].n);
    expect(await n("users")).toBe(s.world.users.length);
    expect(await n("orders")).toBe(s.world.orders.length);
    expect(await n("order_items")).toBe(s.world.orderItems.length);
    expect(await n("order_events")).toBe(s.world.orderEvents.length);
    expect(await n("payments")).toBe(s.world.payments.length);
    expect(await n("events")).toBe(s.world.events.length);
    expect(await n("audit_log")).toBe(s.world.auditLog.length);
  });

  it("MongoDB has the documents", async () => {
    expect(await s.mongo.collection("product_content").countDocuments()).toBe(25);
    expect(await s.mongo.collection("doc_extractions").countDocuments()).toBe(s.world.kycCases.length);
    expect(await s.mongo.collection("offers").countDocuments()).toBe(8);
    expect(await s.mongo.collection("notification_templates").countDocuments()).toBe(20);
  });

  it("daily_funnel_stats is computed by the rollup, and matches the events", async () => {
    const stats = await rowsOf(s, "select stage, sum(count)::int as n from daily_funnel_stats group by 1");
    const ev = await rowsOf(s, "select name as stage, count(*)::int as n from events group by 1");
    const key = (r: Record<string, unknown>[]) => Object.fromEntries(r.map((x) => [String(x.stage), Number(x.n)]));
    expect(key(stats)).toEqual(key(ev));
  });
});
