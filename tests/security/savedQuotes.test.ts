// @vitest-environment node
/** V3b: saved quotes and nudge cooldowns, through the real route handlers, Better Auth and PGlite. */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { createTestDb, TEST_PII_KEY } from "../helpers/pg";
import * as s from "../../src/server/db/schema";
import { createAuth, _setAuthForTests, type Auth } from "../../src/server/auth/auth";
import { _resetMemoryRateLimits } from "../../src/server/ratelimit";
import { _setRedisForTests, type CacheRedis } from "../../src/server/redis";
import { _resetNudgeCooldownsForTests, _setNudgeRulesForTests } from "../../src/server/nudges/service";
import { sealSavedQuote, type SealedFields } from "../../src/server/quotes/seal";
import { verifyQuoteToken } from "../../src/server/tokens";
import type { NudgeRule } from "../../src/domain/nudges";
import { buildNudges } from "../../scripts/seed/nudges";
import { POST as authPost } from "../../src/app/api/auth/[...all]/route";
import { POST as sendPost } from "../../src/app/api/account/otp/send/route";
import { POST as verifyPost } from "../../src/app/api/account/otp/verify/route";
import { POST as quotePost } from "../../src/app/api/quote/route";
import { POST as savePost } from "../../src/app/api/account/quotes/route";
import { POST as openPost } from "../../src/app/api/account/quotes/open/route";
import { GET as resumeGet } from "../../src/app/api/account/resume/route";
import { POST as nudgePost } from "../../src/app/api/account/nudge/route";

const ORIGIN = "http://localhost:3000";
let ctx: Awaited<ReturnType<typeof createTestDb>>;
let auth: Auth;

beforeAll(async () => {
  vi.stubEnv("PII_ENC_KEY", TEST_PII_KEY.toString("base64"));
  for (const level of ["log", "warn", "error", "info"] as const) vi.spyOn(console, level).mockImplementation(() => undefined);
  ctx = await createTestDb();
  auth = createAuth({
    db: ctx.db as never,
    secret: "test-secret-test-secret-test-secret-123",
    baseURL: ORIGIN,
    secureCookies: false,
    mode: () => "demo",
    piiKey: TEST_PII_KEY,
  });
  _setAuthForTests(auth, ctx.db as never);
  _setNudgeRulesForTests(buildNudges() as NudgeRule[]);
}, 60_000);

afterAll(async () => {
  _setAuthForTests(undefined, undefined);
  _setNudgeRulesForTests(undefined);
  _setRedisForTests(undefined);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await ctx.close();
});

beforeEach(() => {
  vi.stubEnv("OTP_MODE", "demo");
  _resetMemoryRateLimits();
  _resetNudgeCooldownsForTests();
  _setRedisForTests(null);
});

type Json = Record<string, unknown>;
let ipCounter = 0;

class Browser {
  jar = new Map<string, string>();
  private ip = `10.20.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;

  headers(): Record<string, string> {
    const h: Record<string, string> = { origin: ORIGIN, host: "localhost:3000", "content-type": "application/json", "x-forwarded-for": this.ip };
    if (this.jar.size) h.cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ");
    return h;
  }

  async call(handler: (r: NextRequest) => Promise<Response>, method: string, path: string, body?: unknown) {
    const res = await handler(new NextRequest(`${ORIGIN}${path}`, { method, headers: this.headers(), body: body === undefined ? undefined : JSON.stringify(body) }));
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      const value = pair.slice(i + 1);
      if (value && !/max-age=0/i.test(c)) this.jar.set(pair.slice(0, i), value);
      else this.jar.delete(pair.slice(0, i));
    }
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : {}) as Json };
  }

  guest() {
    return this.call(authPost, "POST", "/api/auth/sign-in/anonymous", {});
  }
  async signIn(email: string) {
    const sent = await this.call(sendPost, "POST", "/api/account/otp/send", { channel: "email", contact: email, consent: true });
    const res = await this.call(verifyPost, "POST", "/api/account/otp/verify", { channel: "email", contact: email, code: sent.body.demoCode, consent: true, language: "en" });
    expect(res.status).toBe(200);
    return String((await auth.api.getSession({ headers: new Headers(this.headers()) }))!.user.id);
  }
  /** A real signed quote from /api/quote, as the price step gets it. */
  async quoteToken(productIds = ["P01", "P10"]) {
    const res = await this.call(quotePost, "POST", "/api/quote", {
      profile: { cityTier: 2, employeeCount: 3, numSites: 1, hasGstin: false, segment: "micro" },
      needs: { productIds },
    });
    return String(res.body.quoteToken);
  }
  save(quoteToken: string, extra: Json = {}) {
    return this.call(savePost, "POST", "/api/account/quotes", { quoteToken, ...extra });
  }
  open(id: string) {
    return this.call(openPost, "POST", "/api/account/quotes/open", { id });
  }
  resume() {
    return this.call(resumeGet, "GET", "/api/account/resume");
  }
  nudge(body: Json) {
    return this.call(nudgePost, "POST", "/api/account/nudge", body);
  }
}

let people = 0;
async function account() {
  const b = new Browser();
  const userId = await b.signIn(`quote-user-${++people}@example.test`);
  return { b, userId };
}
async function savedFor(a: Awaited<ReturnType<typeof account>>) {
  const res = await a.b.save(await a.b.quoteToken());
  expect(res.status).toBe(200);
  return String(res.body.id);
}
const rowOf = async (id: string) => (await ctx.db.select().from(s.savedQuotes).where(eq(s.savedQuotes.id, id)))[0];

describe("saving a quote", () => {
  it("stores the token hash, ids + quantities and the recomputed total; never the token", async () => {
    const a = await account();
    const token = await a.b.quoteToken();
    const signed = (await verifyQuoteToken(token)).payload!;
    const res = await a.b.save(token);
    expect(res.body).toMatchObject({ ok: true, monthlyTotalInr: signed.monthlyTotalInr });

    const row = await rowOf(String(res.body.id));
    expect(row.userId).toBe(a.userId);
    expect(row.monthlyTotalPaise).toBe(Math.round(signed.monthlyTotalInr * 100));
    expect(row.items).toEqual(signed.items);
    expect(row.quoteTokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(token);
  });

  it("saving the same quote twice keeps one row", async () => {
    const a = await account();
    const token = await a.b.quoteToken();
    const first = await a.b.save(token);
    const second = await a.b.save(token);
    expect(second.body.id).toBe(first.body.id);
    expect(await ctx.db.select().from(s.savedQuotes).where(eq(s.savedQuotes.userId, a.userId))).toHaveLength(1);
  });

  it("accepts only a token this server signed: no client price, no forged token", async () => {
    const a = await account();
    const token = await a.b.quoteToken();
    expect((await a.b.save(token, { monthlyTotalInr: 1 })).status).toBe(400);
    const [h, p, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, "base64url").toString()), monthlyTotalInr: 1 })).toString("base64url");
    expect(await a.b.save(`${h}.${forged}.${sig}`)).toMatchObject({ status: 409, body: { ok: false, code: "QUOTE_INVALID" } });
    expect(await ctx.db.select().from(s.savedQuotes).where(eq(s.savedQuotes.userId, a.userId))).toHaveLength(0);
  });

  it("no account or no consent means nothing is stored", async () => {
    const guest = new Browser();
    await guest.guest();
    expect((await guest.save(await guest.quoteToken())).status).toBe(401);
    expect((await new Browser().save(await guest.quoteToken())).status).toBe(401);

    const a = await account();
    await ctx.db.update(s.consents).set({ withdrawnAt: new Date() }).where(eq(s.consents.userId, a.userId));
    expect((await a.b.save(await a.b.quoteToken())).status).toBe(403);
    expect(await ctx.db.select().from(s.savedQuotes).where(eq(s.savedQuotes.userId, a.userId))).toHaveLength(0);
  });
});

describe("reopening a saved quote", () => {
  it("is genuine and matches, with a fresh signed quote for the same price", async () => {
    const a = await account();
    const id = await savedFor(a);
    const row = await rowOf(id);
    const res = await a.b.open(id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ genuine: true, matches: true });
    const fresh = (await verifyQuoteToken(String(res.body.quoteToken))).payload!;
    expect(Math.round(fresh.monthlyTotalInr * 100)).toBe(row.monthlyTotalPaise);
    expect(fresh.items).toEqual(row.items);
  });

  const refusedWithoutPrices = (body: Json) => {
    expect(body.matches).toBe(false);
    for (const key of ["bundle", "quote", "quoteToken", "profile", "addons"]) expect(body, key).not.toHaveProperty(key);
  };

  it.each<[string, (row: typeof s.savedQuotes.$inferSelect) => Partial<typeof s.savedQuotes.$inferInsert>]>([
    ["a cheaper total", () => ({ monthlyTotalPaise: 100 })],
    ["another quantity", (r) => ({ items: (r.items as { id: string; qty: number }[]).map((i) => ({ ...i, qty: i.qty + 1 })) })],
    ["another business profile", (r) => ({ profile: { ...(r.profile as object), hasGstin: true, gstinStatus: "Active" } })],
    ["a later expiry", (r) => ({ expiresAt: new Date(r.expiresAt.getTime() + 86_400_000 * 365) })],
    ["a different setup fee", (r) => ({ oneTimeSetupPaise: (r.oneTimeSetupPaise ?? 0) + 1 })],
    ["a made-up seal", () => ({ seal: "a".repeat(64) })],
    ["no seal", () => ({ seal: null })],
  ])("a tampered saved quote is refused: %s", async (_name, change) => {
    const a = await account();
    const id = await savedFor(a);
    await ctx.db.update(s.savedQuotes).set(change(await rowOf(id))).where(eq(s.savedQuotes.id, id));
    const res = await a.b.open(id);
    expect(res.body).toMatchObject({ genuine: false, reason: "TAMPERED" });
    refusedWithoutPrices(res.body);
  });

  it("a genuine record whose price today's catalogue no longer gives asks for a fresh quote", async () => {
    const a = await account();
    const id = await savedFor(a);
    const row = await rowOf(id);
    // As if it had been saved when the price was one rupee lower: correctly sealed, out of date.
    const old = { ...row, monthlyTotalPaise: row.monthlyTotalPaise - 100 } as unknown as SealedFields;
    await ctx.db.update(s.savedQuotes).set({ monthlyTotalPaise: old.monthlyTotalPaise, seal: sealSavedQuote(old, TEST_PII_KEY) }).where(eq(s.savedQuotes.id, id));
    const res = await a.b.open(id);
    expect(res.body).toMatchObject({ genuine: true, reason: "PRICES_CHANGED" });
    refusedWithoutPrices(res.body);
  });

  it("an expired quote asks for a fresh one", async () => {
    const a = await account();
    const id = await savedFor(a);
    await ctx.db.update(s.savedQuotes).set({ status: "EXPIRED" }).where(eq(s.savedQuotes.id, id));
    const res = await a.b.open(id);
    expect(res.body).toMatchObject({ genuine: true, reason: "EXPIRED" });
    refusedWithoutPrices(res.body);
  });

  it("someone else's quote and an unknown ID give the same 404", async () => {
    const owner = await account();
    const other = await account();
    const id = await savedFor(owner);
    const theirs = await other.b.open(id);
    const unknown = await other.b.open("qt_does_not_exist");
    expect([theirs.status, unknown.status]).toEqual([404, 404]);
    expect(theirs.body).toEqual(unknown.body);
    expect((await other.b.resume()).body).toMatchObject({ quote: null });
  });
});

describe("resume", () => {
  it("shows an account its newest quote; guests and withdrawn consent get nothing", async () => {
    const a = await account();
    const id = await savedFor(a);
    expect((await a.b.resume()).body).toMatchObject({ signedIn: true, quote: { id, demo: false } });

    const guest = new Browser();
    await guest.guest();
    expect((await guest.resume()).body).toEqual({ ok: true, signedIn: false, journey: null, quote: null });

    await ctx.db.update(s.consents).set({ withdrawnAt: new Date() }).where(eq(s.consents.userId, a.userId));
    expect((await a.b.resume()).body).toMatchObject({ journey: null, quote: null });
  });
});

describe("nudge cooldown", () => {
  const shown = { moments: ["quote_shown"] };

  it("shows once, then stays quiet for that visitor but not for another", async () => {
    const one = new Browser();
    const two = new Browser();
    await one.guest();
    await two.guest();
    expect((await one.nudge(shown)).body.nudge).toMatchObject({ id: "save_after_quote" });
    expect((await one.nudge(shown)).body.nudge).toBeNull();
    expect((await one.nudge({ moments: ["kyc_started"] })).body.nudge).toMatchObject({ id: "save_kyc_progress" });
    expect((await two.nudge(shown)).body.nudge).toMatchObject({ id: "save_after_quote" });
  });

  it("two requests at once show it once", async () => {
    const b = new Browser();
    await b.guest();
    const both = await Promise.all([b.nudge(shown), b.nudge(shown)]);
    expect(both.filter((r) => r.body.nudge !== null)).toHaveLength(1);
  });

  it("is kept in Redis as nudge:{userId}:{ruleId} for the rule's cooldown", async () => {
    const sets: { key: string; opts: unknown }[] = [];
    const store = new Map<string, string>();
    _setRedisForTests({
      get: async (k: string) => store.get(k) ?? null,
      set: async (k: string, v: string, opts?: { nx?: boolean }) => {
        if (opts?.nx && store.has(k)) return null;
        sets.push({ key: k, opts });
        store.set(k, v);
        return "OK";
      },
    } as unknown as CacheRedis);
    const b = new Browser();
    await b.guest();
    const userId = (await auth.api.getSession({ headers: new Headers(b.headers()) }))!.user.id;
    await b.nudge(shown);
    expect(sets).toEqual([{ key: `nudge:${userId}:save_after_quote`, opts: { nx: true, ex: 7 * 86_400 } }]);
    // A different server instance has no memory of it; Redis still stops the repeat.
    _resetNudgeCooldownsForTests();
    expect((await b.nudge(shown)).body.nudge).toBeNull();
  });

  it("a visitor with no session gets no nudge", async () => {
    expect((await new Browser().nudge(shown)).body).toEqual({ ok: true, nudge: null });
  });

  it("the return banner needs a saved quote and consent, and carries its total", async () => {
    const a = await account();
    const back = { moments: ["return_visit"] };
    expect((await a.b.nudge(back)).body.nudge).toBeNull();
    const id = await savedFor(a);
    const res = await a.b.nudge(back);
    expect(res.body.nudge).toEqual({ id: "return_quote_waiting", required: false, amountInr: (await rowOf(id)).monthlyTotalPaise / 100 });
    expect((await a.b.nudge(back)).body.nudge).toBeNull();

    const b = await account();
    await savedFor(b);
    await ctx.db.update(s.consents).set({ withdrawnAt: new Date() }).where(eq(s.consents.userId, b.userId));
    expect((await b.b.nudge(back)).body.nudge).toBeNull();
  });
});
