// @vitest-environment node
/** V4a: the cart through the real route handlers, Better Auth and PGlite, with a recording fake Redis. */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { createTestDb, TEST_PII_KEY } from "../helpers/pg";
import * as s from "../../src/server/db/schema";
import { createAuth, _setAuthForTests, type Auth } from "../../src/server/auth/auth";
import { _resetMemoryRateLimits } from "../../src/server/ratelimit";
import { _setRedisForTests, type CacheRedis } from "../../src/server/redis";
import { cartResponseSchema, type CartData, type CartOp, type CartProfile } from "../../src/lib/cartContract";
import { POST as authPost } from "../../src/app/api/auth/[...all]/route";
import { POST as sendPost } from "../../src/app/api/account/otp/send/route";
import { POST as verifyPost } from "../../src/app/api/account/otp/verify/route";
import { POST as consentPost } from "../../src/app/api/account/consents/route";
import { POST as exportPost } from "../../src/app/api/account/export/route";
import { POST as deletePost } from "../../src/app/api/account/delete/route";
import { POST as quotePost } from "../../src/app/api/quote/route";
import { POST as cartPost } from "../../src/app/api/cart/route";

const ORIGIN = "http://localhost:3000";
const WEEK = 7 * 24 * 60 * 60;
let ctx: Awaited<ReturnType<typeof createTestDb>>;
let auth: Auth;

class FakeRedis implements CacheRedis {
  store = new Map<string, string>();
  ttl = new Map<string, number | undefined>();
  down = false;
  private check() {
    if (this.down) throw new Error("redis is down");
  }
  async get(key: string) {
    this.check();
    return this.store.get(key) ?? null;
  }
  async set(key: string, value: string, opts?: { ex?: number }) {
    this.check();
    this.store.set(key, value);
    this.ttl.set(key, opts?.ex);
    return "OK";
  }
  async del(...keys: string[]) {
    this.check();
    for (const k of keys) this.store.delete(k);
    return keys.length;
  }
  async sadd() {
    return 1;
  }
  async smembers() {
    return [];
  }
  async expire() {
    return 1;
  }
  async ping() {
    return "PONG";
  }
  carts = () => [...this.store.keys()].filter((k) => k.startsWith("cart:"));
}
let redis: FakeRedis;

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
}, 60_000);

afterAll(async () => {
  _setAuthForTests(undefined, undefined);
  _setRedisForTests(undefined);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await ctx.close();
});

beforeEach(() => {
  vi.stubEnv("OTP_MODE", "demo");
  _resetMemoryRateLimits();
  redis = new FakeRedis();
  _setRedisForTests(redis);
});

type Json = Record<string, unknown>;
let ipCounter = 0;

class Browser {
  jar = new Map<string, string>();
  setCookies: string[] = [];
  private ip = `10.40.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;

  headers(): Record<string, string> {
    const h: Record<string, string> = { origin: ORIGIN, host: "localhost:3000", "content-type": "application/json", "x-forwarded-for": this.ip };
    if (this.jar.size) h.cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ");
    return h;
  }

  async call(handler: (r: NextRequest) => Promise<Response>, path: string, body: unknown) {
    const res = await handler(new NextRequest(`${ORIGIN}${path}`, { method: "POST", headers: this.headers(), body: JSON.stringify(body) }));
    this.setCookies = res.headers.getSetCookie();
    for (const c of this.setCookies) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      const value = pair.slice(i + 1);
      if (value && !/max-age=0/i.test(c)) this.jar.set(pair.slice(0, i), value);
      else this.jar.delete(pair.slice(0, i));
    }
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : {}) as Json };
  }

  cartCall(op: CartOp, productId?: string, extra: Json = {}) {
    return this.call(cartPost, "/api/cart", { op, productId, ...extra });
  }
  async cart(op: CartOp = "view", productId?: string, extra: Json = {}): Promise<CartData> {
    const res = await this.cartCall(op, productId, extra);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return cartResponseSchema.parse(res.body);
  }
  async signIn(email: string) {
    const sent = await this.call(sendPost, "/api/account/otp/send", { channel: "email", contact: email, consent: true });
    const res = await this.call(verifyPost, "/api/account/otp/verify", { channel: "email", contact: email, code: sent.body.demoCode, consent: true, language: "en" });
    expect(res.status).toBe(200);
    const cookies = this.setCookies;
    const userId = String((await auth.api.getSession({ headers: new Headers(this.headers()) }))!.user.id);
    return { userId, cookies };
  }
  guest() {
    return this.call(authPost, "/api/auth/sign-in/anonymous", {});
  }
}

let people = 0;
const email = () => `cart-user-${++people}@example.test`;

async function pgCart(userId: string) {
  const carts = await ctx.db.select().from(s.carts).where(eq(s.carts.userId, userId));
  const items = carts[0] ? await ctx.db.select().from(s.cartItems).where(eq(s.cartItems.cartId, carts[0].id)) : [];
  return { carts, items: items.map((i) => ({ id: i.productId, qty: i.qty, savedForLater: i.savedForLater })).sort((a, b) => a.id.localeCompare(b.id)) };
}

const PROFILE: CartProfile = { cityTier: 2, employeeCount: 3, numSites: 2, hasGstin: false, gstinStatus: null, segment: "micro" };

describe("cart prices", () => {
  it("the total, setup fee, term and yearly plan equal /api/quote's for the same items and profile", async () => {
    const b = new Browser();
    for (const id of ["P04", "P23"]) await b.cart("add", id, { profile: PROFILE });
    const view = await b.cart("view", undefined, { profile: PROFILE });
    const quoted = (await b.call(quotePost, "/api/quote", { profile: PROFILE, needs: { productIds: ["P04", "P23"] } })).body.quote as {
      monthlyTotalInr: number;
      oneTimeSetupInr: number;
      contractMonths: number;
      yearlyPlan: unknown;
      receipt: { lines: { productId: string; quantity: number; totalMonthlyInr: number }[] };
    };
    expect(view.priced).toMatchObject({
      monthlyTotalInr: quoted.monthlyTotalInr,
      oneTimeSetupInr: quoted.oneTimeSetupInr,
      contractMonths: quoted.contractMonths,
      yearlyPlan: quoted.yearlyPlan,
    });
    const pick = (l: { productId: string; quantity: number; totalMonthlyInr: number }) => [l.productId, l.quantity, l.totalMonthlyInr];
    expect(view.priced!.lines.map(pick)).toEqual(quoted.receipt.lines.map(pick));
  });

  it("ignores every price and quantity a client sends", async () => {
    const honest = await new Browser().cart("add", "P04");
    const b = new Browser();
    const forged = { price: 1, unitPriceInr: 1, qty: 999, quantity: 999, monthlyTotalInr: 1, priced: { monthlyTotalInr: 1 }, priceMode: "min" };
    const view = await b.cart("add", "P04", { ...forged, profile: { ...PROFILE, numSites: 1, monthlyTotalInr: 1 } });
    expect(view.priced!.monthlyTotalInr).toBe(honest.priced!.monthlyTotalInr);
    expect(view.priced!.lines[0]).toMatchObject({ quantity: 1, unitPriceInr: honest.priced!.lines[0].unitPriceInr });
    expect(JSON.parse(redis.store.get(redis.carts()[0])!)).toEqual([{ productId: "P04", qty: 1 }]);
  });

  it("a dependency the visitor did not add is marked with the product that needs it", async () => {
    const view = await new Browser().cart("add", "P23");
    expect(view.items).toEqual(["P23"]);
    expect(view.priced!.lines.find((l) => l.productId !== "P23")!.addedFor).toEqual({ productId: "P23", productName: "Cloud CCTV" });
  });

  it("validates its input", async () => {
    const b = new Browser();
    expect((await b.cartCall("add")).status).toBe(400);
    expect((await b.cartCall("add", "DROP TABLE")).status).toBe(400);
    expect((await b.cartCall("add", "P99")).body).toEqual({ ok: false, code: "UNKNOWN_PRODUCT" });
  });
});

describe("guest cart", () => {
  it("looking creates nothing; the first add sets an httpOnly 7-day cookie and cart:{guestId} in Redis", async () => {
    const b = new Browser();
    expect(await b.cart()).toMatchObject({ items: [], priced: null, basis: "default" });
    expect(b.setCookies).toEqual([]);
    expect(redis.carts()).toEqual([]);

    await b.cart("add", "P04");
    const cookie = b.setCookies.find((c) => c.startsWith("sathi_cart="))!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).toContain(`Max-Age=${WEEK}`);
    const key = `cart:${b.jar.get("sathi_cart")}`;
    expect(redis.carts()).toEqual([key]);
    expect(redis.ttl.get(key)).toBe(WEEK);
    expect((await b.cart()).items).toEqual(["P04"]);
  });

  it("nothing about the guest or their business is stored, and nothing reaches Postgres", async () => {
    const before = (await ctx.db.select().from(s.carts)).length;
    await new Browser().cart("add", "P04", { profile: PROFILE });
    expect(JSON.parse(redis.store.get(redis.carts()[0])!)).toEqual([{ productId: "P04", qty: 2 }]);
    expect((await ctx.db.select().from(s.carts)).length).toBe(before);
  });

  it("another browser, or a made-up cookie, sees nothing of it", async () => {
    await new Browser().cart("add", "P04");
    const other = new Browser();
    other.jar.set("sathi_cart", "../../cart");
    expect((await other.cart()).items).toEqual([]);
  });

  it("answers 503, not success, when a configured Redis is failing", async () => {
    const b = new Browser();
    redis.down = true;
    expect(await b.cartCall("add", "P04")).toEqual({ status: 503, body: { ok: false, code: "UNAVAILABLE" } });
    expect(b.setCookies).toEqual([]);
  });

  it("save for later needs an account", async () => {
    const b = new Browser();
    await b.cart("add", "P04");
    expect(await b.cartCall("save_for_later", "P04")).toEqual({ status: 401, body: { ok: false, code: "SIGN_IN_REQUIRED" } });
  });

  it("works for a visitor with an anonymous session", async () => {
    const b = new Browser();
    await b.guest();
    expect((await b.cart("add", "P04")).account).toEqual({ signedIn: false, canSaveForLater: false });
    expect(redis.carts()).toHaveLength(1);
  });
});

describe("sign-in merge", () => {
  it("keeps both guest and account items without duplicates, then drops the guest copy", async () => {
    const address = email();
    const first = new Browser();
    const { userId } = await first.signIn(address);
    for (const id of ["P04", "P16"]) await first.cart("add", id);

    // The same person, later, signed out: adds one product they already have and one new one.
    const later = new Browser();
    await later.guest();
    for (const id of ["P04", "P23"]) await later.cart("add", id);
    const { cookies } = await later.signIn(address);

    expect(cookies.some((c) => c.startsWith("sathi_cart=;") && /max-age=0/i.test(c))).toBe(true);
    expect(cookies.some((c) => c.includes("session_token="))).toBe(true);
    expect(redis.carts()).toEqual([]);
    const stored = await pgCart(userId);
    expect(stored.carts).toHaveLength(1);
    expect(stored.items.map((i) => i.id)).toEqual(["P04", "P16", "P23"]);
    expect((await later.cart()).items.sort()).toEqual(["P04", "P16", "P23"]);
  });

  it("clamps a merged quantity by the rules", async () => {
    const b = new Browser();
    await b.cart("add", "P04");
    redis.store.set(redis.carts()[0], JSON.stringify([{ productId: "P04", qty: 100000 }]));
    const { userId } = await b.signIn(email());
    expect((await pgCart(userId)).items).toEqual([{ id: "P04", qty: 50, savedForLater: false }]);
  });

  it("if the merge at sign-in fails, sign-in stands and the next cart request merges", async () => {
    const b = new Browser();
    await b.cart("add", "P04");
    redis.down = true;
    const { userId } = await b.signIn(email());
    expect((await pgCart(userId)).items).toEqual([]);
    redis.down = false;
    expect((await b.cart()).items).toEqual(["P04"]);
    expect((await pgCart(userId)).items.map((i) => i.id)).toEqual(["P04"]);
    expect(redis.carts()).toEqual([]);
    expect(b.jar.has("sathi_cart")).toBe(false);
  });
});

describe("account cart", () => {
  it("keeps saved-for-later items out of the price, exports them, and brings them back", async () => {
    const b = new Browser();
    const { userId } = await b.signIn(email());
    await b.cart("add", "P04");
    await b.cart("add", "P16");
    const saved = await b.cart("save_for_later", "P16");
    expect(saved.items).toEqual(["P04"]);
    expect(saved.saved).toEqual([{ productId: "P16", productName: "Cloud Email & Office Suite" }]);
    expect(saved.priced!.lines.map((l) => l.productId)).toEqual(["P04"]);
    expect(redis.carts()).toEqual([]);

    const exported = await b.call(exportPost, "/api/account/export", {});
    expect((exported.body.carts as { items: Json[] }[])[0].items).toContainEqual(expect.objectContaining({ productId: "P16", savedForLater: true }));

    expect((await b.cart("move_to_cart", "P16")).items).toEqual(["P04", "P16"]);
    await b.cart("remove", "P04");
    expect((await pgCart(userId)).items.map((i) => i.id)).toEqual(["P16"]);
  });

  it("switching saved progress off deletes the account cart and stores nothing more in Postgres", async () => {
    const b = new Browser();
    const { userId } = await b.signIn(email());
    await b.cart("add", "P04");
    expect((await b.call(consentPost, "/api/account/consents", { purpose: "save_progress", granted: false })).status).toBe(200);
    expect((await pgCart(userId)).carts).toEqual([]);

    expect((await b.cart("add", "P16")).account).toEqual({ signedIn: true, canSaveForLater: false });
    expect((await pgCart(userId)).carts).toEqual([]);
    expect(await b.cartCall("save_for_later", "P16")).toEqual({ status: 403, body: { ok: false, code: "CONSENT_REQUIRED" } });
  });

  it("deleting the account removes the cart, including one this browser holds outside it", async () => {
    const b = new Browser();
    const { userId } = await b.signIn(email());
    await b.call(consentPost, "/api/account/consents", { purpose: "save_progress", granted: false });
    await b.cart("add", "P16");
    expect(redis.carts()).toHaveLength(1);
    expect((await b.call(deletePost, "/api/account/delete", { confirm: "DELETE" })).status).toBe(200);
    expect(redis.carts()).toEqual([]);
    expect((await pgCart(userId)).carts).toEqual([]);
    expect(b.jar.size).toBe(0);
  });
});
