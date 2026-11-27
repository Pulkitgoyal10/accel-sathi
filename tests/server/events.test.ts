// @vitest-environment node
/** V8a: no consent, no event; only allow-listed props are kept; the rollup equals the raw counts. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { Browser, startShop } from "../helpers/shop";
import * as s from "../../src/server/db/schema";
import { POST as eventsPost } from "../../src/app/api/events/route";
import { POST as consentPost } from "../../src/app/api/events/consent/route";
import { rollupRecent } from "../../src/server/rollup";
import { JOBS } from "../../src/server/jobs";
import { allowedProps } from "../../src/lib/funnel";
import { _resetMemoryRateLimits } from "../../src/server/ratelimit";

let shop: Awaited<ReturnType<typeof startShop>>;
beforeAll(async () => {
  shop = await startShop();
}, 60_000);
afterAll(async () => shop.stop());
beforeEach(() => {
  _resetMemoryRateLimits();
  vi.stubEnv("MONGODB_URI", "");
});

const send = (b: Browser, events: unknown) => b.call(eventsPost, "/api/events", { events });
const rows = () => shop.db.select().from(s.events);
const one = [{ name: "quote", props: { step: 3, lang: "hi", segment: "micro" } }];

describe("V8a events", () => {
  it("drops events from a visitor with no session, and from an account that has not accepted", async () => {
    const stranger = await send(new Browser(shop.auth), one);
    expect(stranger.body).toEqual({ ok: true, stored: 0 });
    const b = new Browser(shop.auth);
    await b.signIn();
    expect((await send(b, one)).body).toEqual({ ok: true, stored: 0 });
    expect(await rows()).toEqual([]);
  });

  it("stores after consent, stops and deletes on withdrawal", async () => {
    const b = new Browser(shop.auth);
    const userId = await b.signIn();
    expect((await b.call(consentPost, "/api/events/consent", { granted: true })).status).toBe(200);
    expect((await send(b, one)).body).toEqual({ ok: true, stored: 1 });
    await b.call(consentPost, "/api/events/consent", { granted: false });
    expect((await send(b, one)).body).toEqual({ ok: true, stored: 0 });
    expect(await shop.db.select().from(s.events).where(eq(s.events.userId, userId))).toEqual([]);
  });

  it("keeps only allow-listed props with expected shapes, and refuses unknown event names", async () => {
    const dirty = { step: 3, lang: "en", productId: "P04", email: "a@b.com", phone: "9876543210", note: "my shop", segment: "9876543210" };
    expect(allowedProps(dirty)).toEqual({ step: 3, lang: "en", productId: "P04" });
    const b = new Browser(shop.auth);
    const userId = await b.signIn();
    await b.call(consentPost, "/api/events/consent", { granted: true });
    await send(b, [{ name: "quote", props: dirty }]);
    const [stored] = await shop.db.select().from(s.events).where(eq(s.events.userId, userId));
    expect(stored.props).toEqual({ step: 3, lang: "en", productId: "P04" });
    expect((await send(b, [{ name: "password_typed", props: {} }])).status).toBe(400);
  });

  it("rolls up the last 4 days so the counts equal the raw events, and can run twice", async () => {
    await shop.db.delete(s.events);
    const now = new Date("2026-11-27T12:00:00Z");
    const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * 86_400_000);
    const make = (n: number, name: string, daysAgo: number, segment: string) =>
      Array.from({ length: n }, (_, i) => ({ id: `e_${name}_${daysAgo}_${segment}_${i}`, anonId: "a", name, props: { segment }, at: at(daysAgo) }));
    await shop.db.insert(s.events).values([...make(5, "landing", 0, "micro"), ...make(2, "quote", 0, "micro"), ...make(3, "landing", 2, "prof"), ...make(4, "landing", 9, "prof")]);
    await rollupRecent(shop.db as never, now);
    await rollupRecent(shop.db as never, now);
    const stats = await shop.db.select().from(s.dailyFunnelStats).where(eq(s.dailyFunnelStats.source, "live"));
    expect(stats.map((r) => `${r.day} ${r.stage} ${r.segment} ${r.count}`).sort()).toEqual([
      "2026-11-25 landing prof 3",
      "2026-11-27 landing micro 5",
      "2026-11-27 quote micro 2",
    ]);
    const [{ n }] = (await shop.db.execute(sql`select count(*)::int as n from events where at >= '2026-11-24'`)).rows as { n: number }[];
    expect(stats.reduce((a, r) => a + r.count, 0)).toBe(n);
    await expect(JOBS.rollups(shop.db as never)).resolves.toHaveProperty("since");
  });
});
