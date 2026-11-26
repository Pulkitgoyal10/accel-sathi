// @vitest-environment node
/** V3c: IDOR, CSRF, export, hard delete and consent, through the real routes, PGlite and an in-memory MongoDB. */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { eq, getTableName, is, sql } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { createTestDb, TEST_PII_KEY } from "../helpers/pg";
import * as s from "../../src/server/db/schema";
import { hashLookup } from "../../src/server/db/crypto";
import { createAuth, _setAuthForTests, type Auth } from "../../src/server/auth/auth";
import { _resetMemoryRateLimits } from "../../src/server/ratelimit";
import { _setRedisForTests, type CacheRedis } from "../../src/server/redis";
import { _resetNudgeCooldownsForTests, _setNudgeRulesForTests } from "../../src/server/nudges/service";
import { _setExtractionsForTests } from "../../src/server/account/extractions";
import { collectionsFor } from "../../src/server/mongo/collections";
import { recordEvent } from "../../src/server/analytics/recordEvent";
import { appendAudit } from "../../src/server/auditLog";
import { auditHash, GENESIS_HASH } from "../../src/server/audit";
import { middleware } from "../../src/middleware";
import type { NudgeRule } from "../../src/domain/nudges";
import { buildNudges } from "../../scripts/seed/nudges";
import { POST as authPost } from "../../src/app/api/auth/[...all]/route";
import { POST as sendPost } from "../../src/app/api/account/otp/send/route";
import { POST as verifyPost } from "../../src/app/api/account/otp/verify/route";
import { POST as quotePost } from "../../src/app/api/quote/route";
import { POST as savePost } from "../../src/app/api/account/quotes/route";
import { POST as openPost } from "../../src/app/api/account/quotes/open/route";
import { POST as nudgePost } from "../../src/app/api/account/nudge/route";
import { PUT as journeyPut } from "../../src/app/api/account/journey-state/route";
import { GET as overviewGet } from "../../src/app/api/account/overview/route";
import { POST as consentsPost } from "../../src/app/api/account/consents/route";
import { POST as exportPost } from "../../src/app/api/account/export/route";
import { POST as deletePost } from "../../src/app/api/account/delete/route";
import { GET as orderGet } from "../../src/app/api/account/orders/[id]/route";
import { GET as notificationGet } from "../../src/app/api/account/notifications/[id]/route";

const ORIGIN = "http://localhost:3000";
let ctx: Awaited<ReturnType<typeof createTestDb>>;
let auth: Auth;
let mongoServer: MongoMemoryServer;
let mongoClient: MongoClient;
let mongo: Db;

const extractions = () => collectionsFor(mongo).docExtractions.raw;

beforeAll(async () => {
  vi.stubEnv("PII_ENC_KEY", TEST_PII_KEY.toString("base64"));
  for (const level of ["log", "warn", "error", "info"] as const) vi.spyOn(console, level).mockImplementation(() => undefined);
  ctx = await createTestDb();
  auth = createAuth({ db: ctx.db as never, secret: "test-secret-test-secret-test-secret-123", baseURL: ORIGIN, secureCookies: false, mode: () => "demo", piiKey: TEST_PII_KEY });
  _setAuthForTests(auth, ctx.db as never);
  _setNudgeRulesForTests(buildNudges() as NudgeRule[]);
  mongoServer = await MongoMemoryServer.create();
  mongoClient = await new MongoClient(mongoServer.getUri()).connect();
  mongo = mongoClient.db("account_test");
}, 120_000);

afterAll(async () => {
  _setAuthForTests(undefined, undefined);
  _setNudgeRulesForTests(undefined);
  _setExtractionsForTests(undefined);
  _setRedisForTests(undefined);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await ctx.close();
  await mongoClient.close();
  await mongoServer.stop();
});

beforeEach(() => {
  vi.stubEnv("OTP_MODE", "demo");
  _resetMemoryRateLimits();
  _resetNudgeCooldownsForTests();
  _setRedisForTests(null);
  _setExtractionsForTests(extractions());
});

type Json = Record<string, unknown>;
type Handler = (r: NextRequest, c: { params: Promise<{ id: string }> }) => Promise<Response>;
let ipCounter = 0;

class Browser {
  jar = new Map<string, string>();
  setCookies: string[] = [];
  private ip = `10.30.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;

  headers(): Record<string, string> {
    const h: Record<string, string> = { origin: ORIGIN, host: "localhost:3000", "content-type": "application/json", "x-forwarded-for": this.ip };
    if (this.jar.size) h.cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ");
    return h;
  }

  async call(handler: unknown, method: string, url: string, body?: unknown, id = "") {
    const req = new NextRequest(`${ORIGIN}${url}`, { method, headers: this.headers(), body: body === undefined ? undefined : JSON.stringify(body) });
    const res = await (handler as Handler)(req, { params: Promise.resolve({ id }) });
    this.setCookies = res.headers.getSetCookie();
    for (const c of this.setCookies) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      const value = pair.slice(i + 1);
      if (value && !/max-age=0/i.test(c)) this.jar.set(pair.slice(0, i), value);
      else this.jar.delete(pair.slice(0, i));
    }
    const text = await res.text();
    return { status: res.status, text, headers: res.headers, body: (text ? JSON.parse(text) : {}) as Json };
  }

  async signIn(email: string) {
    const sent = await this.call(sendPost, "POST", "/api/account/otp/send", { channel: "email", contact: email, consent: true });
    const res = await this.call(verifyPost, "POST", "/api/account/otp/verify", { channel: "email", contact: email, code: sent.body.demoCode, consent: true, language: "en" });
    expect(res.status).toBe(200);
    return String((await auth.api.getSession({ headers: new Headers(this.headers()) }))!.user.id);
  }
  async saveQuote() {
    const quoted = await this.call(quotePost, "POST", "/api/quote", {
      profile: { cityTier: 2, employeeCount: 3, numSites: 1, hasGstin: false, segment: "micro" },
      needs: { productIds: ["P01", "P10"] },
    });
    return this.call(savePost, "POST", "/api/account/quotes", { quoteToken: quoted.body.quoteToken });
  }
  overview() {
    return this.call(overviewGet, "GET", "/api/account/overview");
  }
  export() {
    return this.call(exportPost, "POST", "/api/account/export", {});
  }
  remove(body: unknown = { confirm: "DELETE" }) {
    return this.call(deletePost, "POST", "/api/account/delete", body);
  }
  consent(purpose: string, granted: boolean) {
    return this.call(consentsPost, "POST", "/api/account/consents", { purpose, granted });
  }
  order(id: string) {
    return this.call(orderGet, "GET", `/api/account/orders/${id}`, undefined, id);
  }
  notification(id: string) {
    return this.call(notificationGet, "GET", `/api/account/notifications/${id}`, undefined, id);
  }
  openQuote(id: string) {
    return this.call(openPost, "POST", "/api/account/quotes/open", { id });
  }
  nudge(moments: string[]) {
    return this.call(nudgePost, "POST", "/api/account/nudge", { moments });
  }
}

let people = 0;

/** A signed-in account with something in every table that can hold a user's data, plus Mongo. */
async function fullAccount() {
  const tag = `u${++people}`;
  const email = `${tag}-person@example.test`;
  const b = new Browser();
  const userId = await b.signIn(email);
  const db = ctx.db;
  const quoteId = String((await b.saveQuote()).body.id);
  await b.call(journeyPut, "PUT", "/api/account/journey-state", { step: 3, items: [{ id: "P01", qty: 1 }] });
  for (const p of ["notifications", "analytics", "marketing"]) await b.consent(p, true);
  const [user] = await db.select().from(s.users).where(eq(s.users.id, userId));
  const ids = { order: `ord_${tag}`, note: `ntf_${tag}`, kyc: `kyc_${tag}`, cart: `cart_${tag}`, handoff: `hnd_${tag}` };

  await db.insert(s.accounts).values({ id: `acc_${tag}`, userId, providerId: "test", accountId: tag });
  await db.insert(s.businessProfiles).values({ id: `bp_${tag}`, userId, segment: "micro", hasGstin: true, gstinStatus: "Active", gstinMasked: "29•••••••••1Z5X", gstinHash: `gsthash-${tag}` });
  await db.insert(s.carts).values({ id: ids.cart, userId });
  await db.insert(s.cartItems).values({ id: `ci_${tag}`, cartId: ids.cart, productId: "P01", qty: 2 });
  await db.insert(s.orders).values({ id: ids.order, userId, idempotencyKey: `idem-${tag}`, totalPaise: 99_900 });
  await db.insert(s.orderItems).values({ id: `oi_${tag}`, orderId: ids.order, productId: "P01", qty: 1, unitPaise: 99_900 });
  await db.insert(s.orderEvents).values({ id: `oe_${tag}`, orderId: ids.order, status: "PENDING" });
  await db.insert(s.payments).values({ id: `pay_${tag}`, orderId: ids.order, provider: "mock", intentId: `intent-secret-${tag}`, status: "FAILED", amountPaise: 99_900, method: "upi_id" });
  await db.insert(s.notifications).values({ id: ids.note, userId, kind: "order_placed", title: `Title ${tag}`, body: `Body ${tag}` });
  await db.insert(s.pushSubscriptions).values({ id: `push_${tag}`, userId, endpoint: `https://push.example.test/${tag}`, keys: { auth: `push-key-${tag}` } });
  await db.insert(s.kycCases).values({ id: ids.kyc, userId, status: "NEEDS_REVIEW", ruleCodes: ["R_KYC"], extractionRef: ids.kyc });
  await db.insert(s.handoffs).values({ id: ids.handoff, userId, reasonCode: "callback", brief: `Brief ${tag}` });
  await recordEvent(db as never, userId, { name: "quote_viewed", props: { step: 3 } });
  await extractions().insertOne({ caseId: ids.kyc, docType: "udyam_certificate", fields: { tradeName: `Trade ${tag}` }, confidence: { tradeName: 0.9 }, model: "test", createdAt: new Date(), source: "live" });
  // A code that was asked for and never used.
  await b.call(sendPost, "POST", "/api/account/otp/send", { channel: "email", contact: email, consent: true });

  /** Strings that identify this person or their records, and must be gone after deletion. */
  const marks = [userId, user.email, hashLookup(email, TEST_PII_KEY), tag + "-person", quoteId, ...Object.values(ids)];
  return { b, userId, email, tag, quoteId, ids, marks, user };
}

const allTables = (Object.values(s) as unknown[]).filter((v): v is PgTable => is(v, PgTable));
const userTables = allTables.filter((t) => getTableConfig(t).columns.some((c) => c.name === "user_id"));
const rowsFor = async (table: PgTable, userId: string) =>
  Number((await ctx.client.query<{ n: string }>(`select count(*) as n from ${getTableName(table)} where user_id = $1`, [userId])).rows[0].n);

/** Every row of every table and every Mongo document, as text. */
async function dump(): Promise<string> {
  const parts: string[] = [];
  for (const t of allTables) parts.push(JSON.stringify((await ctx.client.query(`select * from ${getTableName(t)}`)).rows));
  for (const c of await mongo.collections()) parts.push(JSON.stringify(await c.find({}).toArray()));
  return parts.join("\n");
}

async function chainIsWhole() {
  const rows = await ctx.db.select().from(s.auditLog);
  const next = new Map(rows.map((r) => [r.prevHash, r]));
  expect(next.size, "no two rows share a predecessor").toBe(rows.length);
  let prev = GENESIS_HASH;
  let walked = 0;
  for (let r = next.get(prev); r; r = next.get(prev)) {
    expect(r.hash).toBe(auditHash(prev, r));
    prev = r.hash;
    walked++;
  }
  expect(walked).toBe(rows.length);
}

describe("IDOR: one account can never reach another's records", () => {
  it("someone else's quote, order and notification give the same 404 as an unknown ID", async () => {
    const a = await fullAccount();
    const other = await fullAccount();
    for (const [name, ask, theirs] of [
      ["order", (id: string) => a.b.order(id), other.ids.order],
      ["notification", (id: string) => a.b.notification(id), other.ids.note],
      ["quote", (id: string) => a.b.openQuote(id), other.quoteId],
    ] as const) {
      const foreign = await ask(theirs);
      const unknown = await ask("does_not_exist");
      expect([foreign.status, unknown.status], name).toEqual([404, 404]);
      expect(foreign.text, name).toBe(unknown.text);
    }
    // The owner does get them.
    expect((await other.b.order(other.ids.order)).status).toBe(200);
    expect((await other.b.notification(other.ids.note)).status).toBe(200);
    expect((await other.b.openQuote(other.quoteId)).status).toBe(200);
    // A malformed ID is just another unknown one.
    expect((await a.b.order("../../etc")).status).toBe(404);
  });

  it("the overview and the export of one account carry nothing of another's", async () => {
    const a = await fullAccount();
    const other = await fullAccount();
    for (const res of [await a.b.overview(), await a.b.export()]) {
      expect(res.status).toBe(200);
      for (const mark of [...other.marks, other.email, `Trade ${other.tag}`, `Title ${other.tag}`, `Brief ${other.tag}`]) {
        expect(res.text, mark).not.toContain(mark);
      }
    }
  });

  it("guests and signed-out visitors get 401 on every account route", async () => {
    const guest = new Browser();
    await guest.call(authPost, "POST", "/api/auth/sign-in/anonymous", {});
    for (const b of [guest, new Browser()]) {
      const answers = [await b.overview(), await b.export(), await b.remove(), await b.consent("analytics", true), await b.order("x"), await b.notification("x")];
      expect(answers.map((r) => r.status)).toEqual([401, 401, 401, 401, 401, 401]);
    }
  });
});

describe("CSRF: a cross-origin POST is refused", () => {
  it.each(["/api/account/consents", "/api/account/export", "/api/account/delete"])("%s", (url) => {
    const run = (headers: Record<string, string>) => middleware(new NextRequest(`${ORIGIN}${url}`, { method: "POST", headers: { host: "localhost:3000", ...headers } }));
    expect(run({ origin: "https://evil.example", cookie: "better-auth.session_token=x" }).status).toBe(403);
    expect(run({ cookie: "better-auth.session_token=x" }).status).toBe(403);
    expect(run({ origin: ORIGIN, cookie: "better-auth.session_token=x" }).status).toBe(200);
  });
});

describe("download my data", () => {
  it("has every category, the user's own email, and masked identifiers only", async () => {
    const a = await fullAccount();
    const res = await a.b.export();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain("accel-sathi-my-data.json");
    expect(res.headers.get("cache-control")).toContain("no-store");
    const data = res.body as Record<string, never>;
    expect((data.account as Json).email).toBe(a.email);
    expect((data.businessProfile as Json).gstinMasked).toBe("29•••••••••1Z5X");
    for (const key of ["sessions", "consents", "savedQuotes", "carts", "orders", "notifications", "pushSubscriptions", "kycCases", "documentExtractions", "handoffs", "analyticsEvents"]) {
      expect((data[key] as unknown[]).length, key).toBeGreaterThan(0);
    }
    expect(data.savedJourney).toMatchObject({ step: 3 });
    expect((data.orders as unknown as { items: unknown[]; payments: unknown[] }[])[0].payments).toHaveLength(1);

    const [row] = await ctx.db.select().from(s.users).where(eq(s.users.id, a.userId));
    const [session] = await ctx.db.select().from(s.sessions).where(eq(s.sessions.userId, a.userId));
    const [quote] = await ctx.db.select().from(s.savedQuotes).where(eq(s.savedQuotes.userId, a.userId));
    const secrets = [row.email, row.emailHash!, row.emailEnc!, session.token, quote.seal!, quote.quoteTokenHash, `gsthash-${a.tag}`, `push-key-${a.tag}`, "push.example.test", `intent-secret-${a.tag}`, `idem-${a.tag}`];
    for (const secret of secrets) expect(res.text, secret).not.toContain(secret);
  });

  it("is rate limited", async () => {
    const a = await fullAccount();
    _resetMemoryRateLimits();
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await a.b.export()).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
  });
});

describe("delete my account", () => {
  it("every table with a user_id is filled first, so a new one cannot be forgotten", async () => {
    const a = await fullAccount();
    for (const t of userTables) expect(await rowsFor(t, a.userId), `${getTableName(t)} has no row: teach fullAccount(), delete and export about it`).toBeGreaterThan(0);
    // ...and each is named in the export. Add new tables here only after export.ts includes them.
    expect(userTables.map(getTableName).sort()).toEqual(
      ["accounts", "business_profiles", "carts", "consents", "events", "handoffs", "journey_states", "kyc_cases", "notifications", "orders", "push_subscriptions", "saved_quotes", "sessions"].sort()
    );
  });

  it("removes every trace of the user from Postgres and Mongo, and nothing of anyone else's", async () => {
    const a = await fullAccount();
    const keep = await fullAccount();
    const before = await dump();
    for (const mark of a.marks.filter((m) => m !== `${a.tag}-person`)) expect(before, mark).toContain(mark);
    const counts = await Promise.all(userTables.map((t) => rowsFor(t, keep.userId)));
    const oldCookies = new Map(a.b.jar);

    const res = await a.b.remove();
    expect(res.status).toBe(200);
    expect(a.b.setCookies.some((c) => /session_token=;|max-age=0/i.test(c))).toBe(true);
    expect(a.b.jar.size).toBe(0);

    const after = await dump();
    for (const mark of a.marks) expect(after, mark).not.toContain(mark);
    for (const leftover of [`Trade ${a.tag}`, `Title ${a.tag}`, `Brief ${a.tag}`, `idem-${a.tag}`, `intent-secret-${a.tag}`, `push-key-${a.tag}`, `gsthash-${a.tag}`, a.user.emailEnc!]) {
      expect(after, leftover).not.toContain(leftover);
    }
    expect(await Promise.all(userTables.map((t) => rowsFor(t, keep.userId)))).toEqual(counts);
    expect(await extractions().countDocuments({ caseId: keep.ids.kyc })).toBe(1);

    // The old cookie is dead.
    a.b.jar = oldCookies;
    expect((await a.b.overview()).status).toBe(401);
  });

  it("records that a deletion happened, with nothing about who", async () => {
    const a = await fullAccount();
    await a.b.remove();
    const rows = await ctx.db.select().from(s.auditLog).where(eq(s.auditLog.action, "account.delete"));
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect([r.actor, r.target]).toEqual(["user", null]);
    await chainIsWhole();
  });

  it("needs the exact confirmation", async () => {
    const a = await fullAccount();
    for (const body of [{}, { confirm: "delete" }, { confirm: "DELETE", userId: "someone" }]) expect((await a.b.remove(body)).status).toBe(400);
    expect((await a.b.overview()).status).toBe(200);
  });

  it("if Mongo fails, nothing is deleted and deleting again finishes the job", async () => {
    const a = await fullAccount();
    _setExtractionsForTests({
      deleteMany: async () => {
        throw new Error("mongo down");
      },
    } as never);
    expect((await a.b.remove()).status).toBe(503);
    for (const t of userTables) expect(await rowsFor(t, a.userId), getTableName(t)).toBeGreaterThan(0);
    _setExtractionsForTests(extractions());
    expect((await a.b.overview()).status).toBe(200);
    expect((await a.b.remove()).status).toBe(200);
    expect(await dump()).not.toContain(a.userId);
  });

  it("removes this user's nudge cooldown keys from Redis", async () => {
    const a = await fullAccount();
    const deleted: string[] = [];
    _setRedisForTests({ get: async () => null, set: async () => "OK", del: async (...keys: string[]) => void deleted.push(...keys) } as unknown as CacheRedis);
    expect((await a.b.remove()).status).toBe(200);
    expect(deleted).toContain(`nudge:${a.userId}:return_quote_waiting`);
    expect(deleted.every((k) => k.startsWith(`nudge:${a.userId}:`))).toBe(true);
  });

  it("audit entries written at the same moment never fork the chain", async () => {
    await Promise.all(Array.from({ length: 5 }, (_, i) => appendAudit(ctx.db as never, { actor: "system", action: `test.parallel_${i}` })));
    await chainIsWhole();
    await expect(
      ctx.db.execute(sql`insert into audit_log (id, actor, action, prev_hash, hash) values ('fork', 'x', 'x', ${GENESIS_HASH}, 'forked')`)
    ).rejects.toThrow();
  });
});

describe("consents", () => {
  const ledger = (userId: string) => ctx.db.select().from(s.consents).where(eq(s.consents.userId, userId)).orderBy(s.consents.createdAt, s.consents.id);

  it("the ledger only grows: a change adds a row and edits none; repeating a choice adds nothing", async () => {
    const a = await fullAccount();
    const before = await ledger(a.userId);
    expect((await a.b.consent("marketing", false)).body).toMatchObject({ consents: { marketing: false } });
    await a.b.consent("marketing", false);
    expect((await a.b.consent("marketing", true)).body).toMatchObject({ consents: { marketing: true } });
    const after = await ledger(a.userId);
    expect(after.length).toBe(before.length + 2);
    for (const row of before) expect(after).toContainEqual(row);
  });

  it("save_progress off: saved data is removed, no nudge, no saving; the account still works", async () => {
    const a = await fullAccount();
    expect((await a.b.consent("save_progress", false)).status).toBe(200);
    for (const t of [s.savedQuotes, s.journeyStates, s.carts]) expect(await rowsFor(t, a.userId), getTableName(t)).toBe(0);
    expect(await rowsFor(s.orders, a.userId)).toBe(1);
    expect((await a.b.nudge(["return_visit"])).body.nudge).toBeNull();
    expect((await a.b.saveQuote()).status).toBe(403);
    expect((await a.b.call(journeyPut, "PUT", "/api/account/journey-state", { step: 2, items: [] })).status).toBe(403);
    // Reading, exporting and deleting need no consent.
    expect([(await a.b.overview()).status, (await a.b.export()).status]).toEqual([200, 200]);
    // Switching it back on saves again.
    await a.b.consent("save_progress", true);
    expect((await a.b.saveQuote()).status).toBe(200);
  });

  it("no analytics events without the analytics consent, and turning it off removes them", async () => {
    const event = { name: "quote_viewed", props: { step: 3 } };
    const b = new Browser();
    const userId = await b.signIn("analytics-person@example.test");
    expect(await recordEvent(ctx.db as never, userId, event)).toBe(false);
    expect(await recordEvent(ctx.db as never, null, event)).toBe(false);
    expect(await rowsFor(s.events, userId)).toBe(0);

    await b.consent("analytics", true);
    expect(await recordEvent(ctx.db as never, userId, event)).toBe(true);
    expect(await rowsFor(s.events, userId)).toBe(1);
    await expect(recordEvent(ctx.db as never, userId, { name: "x", props: { note: "call me on my number please" } })).rejects.toThrow();

    await b.consent("analytics", false);
    expect(await rowsFor(s.events, userId)).toBe(0);
    expect(await recordEvent(ctx.db as never, userId, event)).toBe(false);
  });

  it("notifications off drops push sign-ups", async () => {
    const a = await fullAccount();
    await a.b.consent("notifications", false);
    expect(await rowsFor(s.pushSubscriptions, a.userId)).toBe(0);
  });
});

describe("account queries go through forUser", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

  it("no account route, nudge or saved-quote module queries user tables itself", () => {
    const files = [...walk("src/app/api/account"), "src/server/quotes/savedQuotes.ts", "src/server/nudges/service.ts", "src/server/account/export.ts"];
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      const code = readFileSync(f, "utf8");
      expect(code, f).not.toMatch(/\.from\(\s*s\.|\.insert\(\s*s\.|\.update\(\s*s\.|\.delete\(\s*s\./);
      expect(code, f).not.toMatch(/^import (?!type)[^\n]*db\/schema/m);
    }
  });
});
