// @vitest-environment node
/** V3a: sign-in security, through the real route handlers, Better Auth and PGlite. */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { createTestDb, TEST_PII_KEY } from "../helpers/pg";
import * as s from "../../src/server/db/schema";
import { decryptPII, encryptPII, hashLookup } from "../../src/server/db/crypto";
import { createAuth, _setAuthForTests, type Auth } from "../../src/server/auth/auth";
import { DEMO_PERSONA_CODE, DEMO_PERSONA_EMAILS, otpMode } from "../../src/server/auth/demo";
import { parseContact } from "../../src/server/auth/contact";
import { sendCode, verifyCode } from "../../src/server/auth/otp";
import { _resetMemoryRateLimits } from "../../src/server/ratelimit";
import { PERSONAS } from "../../scripts/seed/personas";
import { GET as authGet, POST as authPost } from "../../src/app/api/auth/[...all]/route";
import { GET as meGet } from "../../src/app/api/account/me/route";
import { POST as sendPost } from "../../src/app/api/account/otp/send/route";
import { POST as verifyPost } from "../../src/app/api/account/otp/verify/route";
import { PUT as journeyPut } from "../../src/app/api/account/journey-state/route";

const failLink = vi.hoisted(() => ({ on: false }));
vi.mock("../../src/server/auth/link", async (original) => {
  const real = await original<typeof import("../../src/server/auth/link")>();
  return {
    linkAnonymousData: async (...args: Parameters<typeof real.linkAnonymousData>) => {
      if (failLink.on) throw new Error("simulated link failure");
      return real.linkAnonymousData(...args);
    },
  };
});

const ORIGIN = "http://localhost:3000";
let ctx: Awaited<ReturnType<typeof createTestDb>>;
let auth: Auth;
const logged: string[] = [];
/** Every raw contact and code used by any test: none may appear in the database or the logs. */
const rawContacts = new Set<string>();
const rawCodes = new Set<string>();

function makeAuth(secureCookies = false) {
  return createAuth({
    db: ctx.db as never,
    secret: "test-secret-test-secret-test-secret-123",
    baseURL: ORIGIN,
    secureCookies,
    mode: () => otpMode(),
    piiKey: TEST_PII_KEY,
  });
}

beforeAll(async () => {
  vi.stubEnv("PII_ENC_KEY", TEST_PII_KEY.toString("base64"));
  for (const level of ["log", "warn", "error", "info"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(" ")));
  }
  ctx = await createTestDb();
  auth = makeAuth();
  _setAuthForTests(auth, ctx.db as never);
}, 60_000);

afterAll(async () => {
  _setAuthForTests(undefined, undefined);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await ctx.close();
});

beforeEach(() => {
  vi.stubEnv("OTP_MODE", "demo");
  _resetMemoryRateLimits();
  failLink.on = false;
});

/** A tiny browser: keeps cookies, sends Origin and its own IP. */
class Browser {
  jar = new Map<string, string>();
  lastSetCookies: string[] = [];
  constructor(private ip = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.7`) {}

  headers(): Record<string, string> {
    const h: Record<string, string> = {
      origin: ORIGIN,
      host: "localhost:3000",
      "content-type": "application/json",
      "x-forwarded-for": this.ip,
      "user-agent": "VitestBrowser/1.0",
    };
    if (this.jar.size) h.cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ");
    return h;
  }

  async call(handler: (r: NextRequest) => Promise<Response>, method: string, path: string, body?: unknown) {
    const res = await handler(
      new NextRequest(`${ORIGIN}${path}`, {
        method,
        headers: this.headers(),
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    );
    this.lastSetCookies = res.headers.getSetCookie();
    for (const c of this.lastSetCookies) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      const value = pair.slice(i + 1);
      if (value && !/max-age=0/i.test(c)) this.jar.set(pair.slice(0, i), value);
      else this.jar.delete(pair.slice(0, i));
    }
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : null) as Record<string, never> & Record<string, unknown> };
  }

  guest() {
    return this.call(authPost, "POST", "/api/auth/sign-in/anonymous", {});
  }
  me() {
    return this.call(meGet, "GET", "/api/account/me");
  }
  session() {
    return auth.api.getSession({ headers: new Headers(this.headers()) });
  }
  async send(contact: string, channel: "email" | "phone" = "email") {
    rawContacts.add(contact);
    const res = await this.call(sendPost, "POST", "/api/account/otp/send", { channel, contact, consent: true });
    if (typeof res.body?.demoCode === "string") rawCodes.add(res.body.demoCode);
    return res;
  }
  verify(contact: string, code: string, channel: "email" | "phone" = "email") {
    return this.call(verifyPost, "POST", "/api/account/otp/verify", { channel, contact, code, consent: true, language: "en" });
  }
  async signIn(contact: string, channel: "email" | "phone" = "email") {
    const sent = await this.send(contact, channel);
    return this.verify(contact, String(sent.body.demoCode), channel);
  }
}

const wrong = (code: string) => (code === "000000" ? "111111" : "000000");
const userByEmail = async (email: string) =>
  (await ctx.db.select().from(s.users).where(eq(s.users.emailHash, hashLookup(email, TEST_PII_KEY))))[0];

async function seedPersona(email: string, name: string, id: string) {
  const hash = hashLookup(email, TEST_PII_KEY);
  await ctx.db
    .insert(s.users)
    .values({ id, name, email: `${hash}@pii.invalid`, emailVerified: true, emailHash: hash, emailEnc: encryptPII(email, TEST_PII_KEY), source: "seed" })
    .onConflictDoNothing();
}

describe("OTP brute force and expiry", () => {
  it("blocks the code after 5 wrong tries, even if the 6th is right", async () => {
    const b = new Browser();
    const code = String((await b.send("brute@demo.test")).body.demoCode);
    for (let i = 0; i < 5; i++) expect((await b.verify("brute@demo.test", wrong(code))).body.code).toBe("INVALID_OTP");
    const sixth = await b.verify("brute@demo.test", code);
    expect(sixth.status).toBe(429);
    expect(sixth.body.code).toBe("TOO_MANY_ATTEMPTS");
    expect((await b.verify("brute@demo.test", code)).body.code).toBe("INVALID_OTP");
    expect(await b.session()).toBeNull();
    expect(await userByEmail("brute@demo.test")).toBeUndefined();
  });

  it("lets the 5th try succeed", async () => {
    const b = new Browser();
    const code = String((await b.send("fifth@demo.test")).body.demoCode);
    for (let i = 0; i < 4; i++) await b.verify("fifth@demo.test", wrong(code));
    expect((await b.verify("fifth@demo.test", code)).status).toBe(200);
  });

  it("gives the code a 10 minute life and rejects it afterwards", async () => {
    const b = new Browser();
    const before = Date.now();
    const sent = await b.send("expiry@demo.test");
    const [row] = await ctx.db.select().from(s.verifications).where(sql`identifier like ${"%" + hashLookup("expiry@demo.test", TEST_PII_KEY) + "%"}`);
    expect(row.expiresAt.getTime() - before).toBeGreaterThan(599_000);
    expect(row.expiresAt.getTime() - before).toBeLessThan(605_000);
    await ctx.db.update(s.verifications).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(s.verifications.id, row.id));
    const res = await b.verify("expiry@demo.test", String(sent.body.demoCode));
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("OTP_EXPIRED");
  });

  it("a code works once", async () => {
    const b = new Browser();
    const code = String((await b.send("once@demo.test")).body.demoCode);
    expect((await b.verify("once@demo.test", code)).status).toBe(200);
    expect((await new Browser().verify("once@demo.test", code)).body.code).toBe("INVALID_OTP");
  });

  it("stores the code as a keyed hash, never in plain text", async () => {
    const code = String((await new Browser().send("hashed@demo.test")).body.demoCode);
    const [row] = await ctx.db.select().from(s.verifications).where(sql`identifier like ${"%" + hashLookup("hashed@demo.test", TEST_PII_KEY) + "%"}`);
    const [stored, tries] = row.value.split(":");
    expect(tries).toBe("0");
    expect(stored).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(stored).not.toContain(code);
  });
});

describe("per-contact and per-IP limits", () => {
  it("allows 5 codes per contact whatever the IP, then refuses", async () => {
    for (let i = 0; i < 5; i++) expect((await new Browser(`10.1.0.${i}`).send("flood@demo.test")).status).toBe(200);
    expect((await new Browser("10.1.0.99").send("flood@demo.test")).status).toBe(429);
  });

  it("allows 10 sends a minute per IP whatever the contact, then refuses", async () => {
    const b = new Browser("10.2.0.1");
    for (let i = 0; i < 10; i++) expect((await b.send(`ip${i}@demo.test`)).status).toBe(200);
    expect((await b.send("ip10@demo.test")).status).toBe(429);
  });

  it("limits verification attempts per contact across resends and IPs", async () => {
    let status = 0;
    for (let i = 0; i < 11; i++) status = (await new Browser(`10.3.0.${i}`).verify("guess@demo.test", "123123")).status;
    expect(status).toBe(429);
  });
});

describe("demo codes", () => {
  it("the server's persona list matches the seed", () => {
    expect([...DEMO_PERSONA_EMAILS].sort()).toEqual(PERSONAS.map((p) => p.email).sort());
  });

  it("OTP_MODE=demo: a persona gets 246810 and signs in to the seeded account", async () => {
    await seedPersona("ramesh@demo.test", "Ramesh Kumar", "usr_seed_ramesh");
    const b = new Browser();
    expect((await b.send("Ramesh@Demo.test ")).body.demoCode).toBe(DEMO_PERSONA_CODE);
    const res = await b.verify("ramesh@demo.test", DEMO_PERSONA_CODE);
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ name: "Ramesh Kumar", contact: "r••••@demo.test" });
    expect((await b.session())!.user.id).toBe("usr_seed_ramesh");
    expect((await b.me()).body).toMatchObject({ signedIn: true, user: { name: "Ramesh Kumar" } });
  });

  it("246810 does not work for anyone else", async () => {
    const b = new Browser();
    const sent = await b.send("someone@demo.test");
    expect(sent.body.demoCode).not.toBe(DEMO_PERSONA_CODE);
    expect((await b.verify("someone@demo.test", DEMO_PERSONA_CODE)).body.code).toBe("INVALID_OTP");
  });

  it.each(["live", "", "DEMO", "true"])("OTP_MODE=%j: no code is sent and 246810 is rejected", async (mode) => {
    await seedPersona("kavya@demo.test", "Dr. Kavya Rao", "usr_seed_kavya");
    // A demo code left over from before the mode changed.
    await new Browser().send("kavya@demo.test");
    vi.stubEnv("OTP_MODE", mode);
    const b = new Browser();
    const sent = await b.send("kavya@demo.test");
    expect(sent.status).toBe(503);
    expect(sent.body).toEqual({ ok: false, code: "DELIVERY_UNAVAILABLE" });
    expect((await b.verify("kavya@demo.test", DEMO_PERSONA_CODE)).body.code).toBe("INVALID_OTP");
    expect(await b.session()).toBeNull();
    expect((await b.send("9876500001", "phone")).body.code).toBe("PHONE_DEMO_ONLY");
  });

  it("outside demo mode the code generator never hands a persona 246810", async () => {
    vi.stubEnv("OTP_MODE", "live");
    await ctx.db.delete(s.verifications);
    const contact = parseContact("email", "anita@demo.test", TEST_PII_KEY)!;
    // Drive Better Auth directly, past our live-mode refusal, to prove the second layer.
    const code = await auth.api.createVerificationOTP({ body: { email: `${contact.hash}@pii.invalid`, type: "sign-in" } });
    expect(code).toMatch(/^\d{6}$/);
    const deps = { auth, db: ctx.db as never, mode: "live" as const, piiKey: TEST_PII_KEY };
    expect((await sendCode(deps, contact, new Headers())).ok).toBe(false);
    if (code !== DEMO_PERSONA_CODE) {
      const res = await verifyCode(deps, contact, DEMO_PERSONA_CODE, "en", new Headers({ origin: ORIGIN }));
      expect(res).toEqual({ ok: false, code: "INVALID_OTP" });
    }
  });

  it("answers the same for a known and an unknown contact", async () => {
    await seedPersona("gurpreet@demo.test", "Gurpreet Singh", "usr_seed_gurpreet");
    const known = await new Browser().send("gurpreet@demo.test");
    const unknown = await new Browser().send("nobody@demo.test");
    expect(Object.keys(known.body).sort()).toEqual(Object.keys(unknown.body).sort());
    expect(known.status).toBe(unknown.status);
  });

  it("phone sign-in works in demo mode, in any common spelling, as one account", async () => {
    const first = new Browser();
    expect((await first.signIn("98765 43210", "phone")).body.user).toEqual({ name: "", contact: "+91 •••••• 3210" });
    const second = new Browser();
    await second.signIn("+91-9876543210", "phone");
    expect((await second.session())!.user.id).toBe((await first.session())!.user.id);
    expect((await second.me()).body).toMatchObject({ user: { contact: "+91 •••••• 3210" } });
  });
});

describe("linking the guest to the account", () => {
  async function giveGuestData(userId: string, tag: string) {
    await ctx.db.insert(s.carts).values({ id: `cart_${tag}`, userId });
    await ctx.db.insert(s.cartItems).values([
      { id: `ci_${tag}_1`, cartId: `cart_${tag}`, productId: "P01", qty: 3 },
      { id: `ci_${tag}_2`, cartId: `cart_${tag}`, productId: "P02", qty: 1 },
    ]);
    await ctx.db.insert(s.savedQuotes).values({ id: `q_${tag}`, userId, quoteTokenHash: `h_${tag}`, items: [{ id: "P01", qty: 1 }], monthlyTotalPaise: 99900, expiresAt: new Date(Date.now() + 7_200_000) });
    await ctx.db.insert(s.journeyStates).values({ userId, step: 3, answers: { segment: "micro" }, items: [{ id: "P01", qty: 1 }] });
    await ctx.db.insert(s.consents).values({ id: `con_${tag}`, userId, purpose: "analytics", granted: true, version: "v1" });
  }

  it("moves the cart, saved quotes and journey state to a new account, then deletes the guest", async () => {
    const b = new Browser();
    await b.guest();
    const guest = (await b.session())!;
    expect((await b.me()).body).toMatchObject({ signedIn: false, guest: true });
    await giveGuestData(guest.user.id, "new");

    expect((await b.signIn("linker@demo.test")).status).toBe(200);
    const id = (await b.session())!.user.id;
    expect(id).not.toBe(guest.user.id);
    expect((await ctx.db.select().from(s.carts).where(eq(s.carts.id, "cart_new")))[0].userId).toBe(id);
    expect(await ctx.db.select().from(s.cartItems).where(eq(s.cartItems.cartId, "cart_new"))).toHaveLength(2);
    expect((await ctx.db.select().from(s.savedQuotes).where(eq(s.savedQuotes.id, "q_new")))[0].userId).toBe(id);
    expect((await ctx.db.select().from(s.journeyStates).where(eq(s.journeyStates.userId, id)))[0].step).toBe(3);
    expect((await ctx.db.select().from(s.consents).where(eq(s.consents.id, "con_new")))[0].userId).toBe(id);
    expect(await ctx.db.select().from(s.users).where(eq(s.users.id, guest.user.id))).toHaveLength(0);
  });

  it("merges into an account that already has a cart, keeping the larger quantity", async () => {
    await seedPersona("arjun@demo.test", "Reviewer Arjun", "usr_seed_arjun");
    await ctx.db.insert(s.carts).values({ id: "cart_mine", userId: "usr_seed_arjun" });
    await ctx.db.insert(s.cartItems).values({ id: "ci_mine", cartId: "cart_mine", productId: "P01", qty: 1 });
    const b = new Browser();
    await b.guest();
    await giveGuestData((await b.session())!.user.id, "merge");
    await b.signIn("arjun@demo.test");

    const carts = await ctx.db.select().from(s.carts).where(eq(s.carts.userId, "usr_seed_arjun"));
    expect(carts.map((c) => c.id)).toEqual(["cart_mine"]);
    const items = await ctx.db.select().from(s.cartItems).where(eq(s.cartItems.cartId, "cart_mine"));
    expect(items.map((i) => [i.productId, i.qty]).sort()).toEqual([["P01", 3], ["P02", 1]]);
    expect((await ctx.db.select().from(s.savedQuotes).where(eq(s.savedQuotes.id, "q_merge")))[0].userId).toBe("usr_seed_arjun");
  });

  it("keeps the guest and its data, and signs nobody in, if the move fails", async () => {
    const b = new Browser();
    await b.guest();
    const guestId = (await b.session())!.user.id;
    await giveGuestData(guestId, "fail");
    const code = String((await b.send("failed-link@demo.test")).body.demoCode);
    failLink.on = true;
    const res = await b.verify("failed-link@demo.test", code);
    expect(res.status).toBe(503);
    expect(b.lastSetCookies).toEqual([]);
    expect((await b.session())!.user.id).toBe(guestId);
    expect((await ctx.db.select().from(s.savedQuotes).where(eq(s.savedQuotes.id, "q_fail")))[0].userId).toBe(guestId);
  });
});

describe("sessions and cookies", () => {
  it("changes the session id and token on sign-in; the old cookie stops working", async () => {
    const b = new Browser();
    await b.guest();
    const guest = (await b.session())!;
    const oldCookies = new Map(b.jar);
    await b.signIn("rotate@demo.test");
    const signedIn = (await b.session())!;
    expect(signedIn.session.id).not.toBe(guest.session.id);
    expect(signedIn.session.token).not.toBe(guest.session.token);

    const replay = new Browser();
    replay.jar = oldCookies;
    expect(await replay.session()).toBeNull();
  });

  it("also rotates when a signed-in visitor signs in again", async () => {
    const b = new Browser();
    await b.signIn("again@demo.test");
    const first = (await b.session())!;
    const oldCookies = new Map(b.jar);
    await b.signIn("again@demo.test");
    expect((await b.session())!.session.id).not.toBe(first.session.id);
    const replay = new Browser();
    replay.jar = oldCookies;
    expect(await replay.session()).toBeNull();
  });

  it("sets httpOnly, SameSite=Lax cookies, and Secure in production", async () => {
    const secure = makeAuth(true);
    _setAuthForTests(secure, ctx.db as never);
    try {
      const b = new Browser();
      await b.guest();
      const guestCookies = b.lastSetCookies;
      await b.signIn("cookie@demo.test");
      for (const list of [guestCookies, b.lastSetCookies]) {
        const cookie = list.find((c) => c.includes("session_token="))!;
        expect(cookie).toMatch(/;\s*HttpOnly/i);
        expect(cookie).toMatch(/;\s*Secure/i);
        expect(cookie).toMatch(/;\s*SameSite=Lax/i);
      }
    } finally {
      _setAuthForTests(auth, ctx.db as never);
    }
  });

  it("sign-out ends the session", async () => {
    const b = new Browser();
    await b.signIn("leaver@demo.test");
    const kept = new Map(b.jar);
    expect((await b.call(authPost, "POST", "/api/auth/sign-out", {})).status).toBe(200);
    const replay = new Browser();
    replay.jar = kept;
    expect(await replay.session()).toBeNull();
  });

  it.each([
    ["POST", "/api/auth/email-otp/send-verification-otp"],
    ["POST", "/api/auth/sign-in/email-otp"],
    ["POST", "/api/auth/email-otp/check-verification-otp"],
    ["POST", "/api/auth/sign-up/email"],
    ["POST", "/api/auth/update-user"],
    ["POST", "/api/auth/delete-anonymous-user"],
    ["GET", "/api/auth/list-sessions"],
    ["GET", "/api/auth/sign-in/anonymous"],
  ])("does not expose %s %s", async (method, path) => {
    const res = await new Browser().call(method === "GET" ? authGet : authPost, method, path, method === "GET" ? undefined : {});
    expect(res.status).toBe(404);
  });
});

describe("consent", () => {
  it("sends nothing and stores nothing without consent", async () => {
    const before = (await ctx.db.select().from(s.verifications)).length;
    const res = await new Browser().call(sendPost, "POST", "/api/account/otp/send", { channel: "email", contact: "noconsent@demo.test", consent: false });
    expect(res.status).toBe(400);
    expect((await ctx.db.select().from(s.verifications)).length).toBe(before);
  });

  it("records save_progress once in the ledger on sign-in", async () => {
    const b = new Browser();
    await b.signIn("ledger@demo.test");
    await b.signIn("ledger@demo.test");
    const user = await userByEmail("ledger@demo.test");
    const rows = await ctx.db.select().from(s.consents).where(and(eq(s.consents.userId, user.id), eq(s.consents.purpose, "save_progress")));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ granted: true, version: "v1", withdrawnAt: null });
  });

  const snapshot = { step: 3, answers: { segment: "micro", employeeCount: 2 }, items: [{ id: "P01", qty: 1 }] };
  const put = (b: Browser, body: unknown) => b.call(journeyPut, "PUT", "/api/account/journey-state", body);

  it("saves journey state only for a signed-in visitor with consent in force", async () => {
    const guest = new Browser();
    await guest.guest();
    expect((await put(guest, snapshot)).status).toBe(401);
    expect((await put(new Browser(), snapshot)).status).toBe(401);

    const b = new Browser();
    await b.signIn("journey@demo.test");
    expect((await put(b, snapshot)).status).toBe(200);
    expect((await put(b, { ...snapshot, step: 4 })).status).toBe(200);
    const user = await userByEmail("journey@demo.test");
    expect((await ctx.db.select().from(s.journeyStates).where(eq(s.journeyStates.userId, user.id)))[0].step).toBe(4);

    await ctx.db.update(s.consents).set({ withdrawnAt: new Date() }).where(eq(s.consents.userId, user.id));
    expect((await put(b, snapshot)).body.code).toBe("CONSENT_REQUIRED");
  });

  it.each([
    ["a GSTIN", { ...snapshot, gstin: "anything" }],
    ["free text", { ...snapshot, answers: { freeText: "call me" } }],
    ["a quote token", { ...snapshot, quoteToken: "abc" }],
    ["a non-product item", { ...snapshot, items: [{ id: "call me", qty: 1 }] }],
  ])("refuses to store %s in journey state", async (_what, body) => {
    const b = new Browser();
    await b.signIn("strict@demo.test");
    expect((await put(b, body)).status).toBe(400);
  });
});

// Runs last: it scans everything the tests above wrote.
describe("personal data at rest and in logs", () => {
  it("no raw email, phone or code appears in any table", async () => {
    const tables = (await ctx.client.query<{ tablename: string }>("select tablename from pg_tables where schemaname = 'public'")).rows;
    let dump = "";
    for (const { tablename } of tables) dump += JSON.stringify((await ctx.client.query(`select * from "${tablename}"`)).rows);
    expect(dump).toContain("@pii.invalid");
    expect(rawContacts.size).toBeGreaterThan(10);
    for (const raw of rawContacts) expect(dump.toLowerCase(), raw).not.toContain(raw.trim().toLowerCase());
    expect(dump).not.toContain("demo.test");
    expect(dump).not.toContain("9876543210");
  });

  it("the contact is recoverable only by decrypting", async () => {
    const user = await userByEmail("linker@demo.test");
    expect(decryptPII(user.emailEnc!, TEST_PII_KEY)).toBe("linker@demo.test");
    expect(user.email).toBe(`${user.emailHash}@pii.invalid`);
  });

  it("sessions keep no IP address and no browser string", async () => {
    const rows = await ctx.db.select().from(s.sessions);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect([r.ipAddress, r.userAgent]).toEqual([null, null]);
  });

  it("logs contain no contact and no code", () => {
    const all = logged.join("\n");
    for (const raw of rawContacts) expect(all.toLowerCase()).not.toContain(raw.trim().toLowerCase());
    for (const code of rawCodes) expect(all).not.toContain(code);
  });
});
