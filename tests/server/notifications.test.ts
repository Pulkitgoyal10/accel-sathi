// @vitest-environment node
/** V5b: consent gates, templates, the push subscription lifecycle (web-push mocked) and the inbox. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";

const push = vi.hoisted(() => ({ send: vi.fn(async (..._args: unknown[]) => ({ statusCode: 201 })) }));
vi.mock("web-push", () => ({ sendNotification: push.send }));

import { Browser, startShop } from "../helpers/shop";
import * as s from "../../src/server/db/schema";
import { NOTIFICATION_KINDS, renderNotification, type NotificationKind } from "../../src/domain/notifications";
import { buildTemplates } from "../../src/lib/notificationTemplates";
import { notify } from "../../src/server/notifications/notify";
import { isPushEndpoint } from "../../src/server/notifications/push";
import { _resetTemplateCache } from "../../src/server/notifications/templates";
import { appendConsent } from "../../src/server/auth/consent";
import { setConsent } from "../../src/server/account/consents";
import { deleteAccount } from "../../src/server/account/deleteAccount";
import { runReminders } from "../../src/server/jobs/reminders";
import { _resetMemoryRateLimits } from "../../src/server/ratelimit";
import { GET as inboxGet, POST as inboxPost } from "../../src/app/api/account/notifications/route";
import { GET as pushGet, POST as pushPost } from "../../src/app/api/account/push/route";
import { POST as kycPost } from "../../src/app/api/kyc/evaluate/route";
import { POST as quoteSavePost } from "../../src/app/api/account/quotes/route";
import { signedQuoteFor } from "../helpers/signedQuote";

let shop: Awaited<ReturnType<typeof startShop>>;
beforeAll(async () => {
  shop = await startShop();
}, 60_000);
afterAll(async () => shop.stop());

const emails: { to: string[]; subject: string }[] = [];
beforeEach(() => {
  _resetMemoryRateLimits();
  _resetTemplateCache();
  push.send.mockReset();
  push.send.mockImplementation(async () => ({ statusCode: 201 }));
  emails.length = 0;
  vi.stubEnv("MONGODB_URI", "");
  vi.stubEnv("QSTASH_TOKEN", "");
  vi.stubEnv("RESEND_API_KEY", "re_test_not_real");
  vi.stubEnv("VAPID_PUBLIC_KEY", "test-public");
  vi.stubEnv("VAPID_PRIVATE_KEY", "test-private");
  vi.stubEnv("VAPID_SUBJECT", "https://example.test");
  vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
    expect(url).toBe("https://api.resend.com/emails");
    emails.push(JSON.parse(init.body));
    return new Response("{}", { status: 200 });
  });
});
afterEach(() => vi.unstubAllGlobals());

const db = () => shop.db as never;
let n = 0;
const subscription = (name = `d${++n}`) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } });

async function person() {
  const b = new Browser(shop.auth);
  const email = `notify-${++n}@example.test`;
  const userId = await b.signIn(email);
  return { b, userId, email };
}
const send = (userId: string, kind: NotificationKind, vars: Record<string, string> = { orderId: "ORD-1" }, id = `ntf_t${++n}`) =>
  notify(db(), { id, userId, kind, vars, link: "/order/ORD-1", now: new Date() });
const rowsOf = (userId: string) => shop.db.select().from(s.notifications).where(eq(s.notifications.userId, userId));
const subsOf = (userId: string) => shop.db.select().from(s.pushSubscriptions).where(eq(s.pushSubscriptions.userId, userId));
const addSub = async (userId: string) => void (await shop.db.insert(s.pushSubscriptions).values({ id: `ps${++n}`, userId, ...subscription() }));

async function inbox(b: Browser, locale = "en") {
  const res = await inboxGet(new NextRequest(`http://localhost:3000/api/account/notifications?locale=${locale}`, { headers: b.headers() }));
  return (await res.json()) as { signedIn: boolean; unread: number; items: { id: string; title: string; body: string; read: boolean; link: string | null }[] };
}

describe("templates", () => {
  it("exist for every kind in all three languages, with every placeholder filled", () => {
    const templates = new Map(buildTemplates().map((t) => [t.id, t]));
    for (const kind of NOTIFICATION_KINDS) {
      const template = templates.get(kind)!;
      expect(template, kind).toBeDefined();
      for (const locale of ["en", "hi", "pa"] as const) {
        const vars = Object.fromEntries(template.variables.map((v) => [v, v === "date" ? "2026-07-20" : "X1"]));
        const text = renderNotification(template, locale, vars)!;
        expect(text.title.length, `${kind} ${locale}`).toBeGreaterThan(0);
        expect(`${text.title} ${text.body}`).not.toMatch(/[{}]/);
        if (locale !== "en") expect(text.title).not.toBe(template.texts.en.title);
      }
    }
  });

  it("show nothing half-filled, and take per-language values", () => {
    const t = buildTemplates().find((x) => x.id === "kyc_failed")!;
    expect(renderNotification(t, "en", {})).toBeNull();
    expect(renderNotification(t, "hi", { reason_en: "blurred", reason_hi: "धुंधला" })!.body).toContain("धुंधला");
  });
});

describe("consent gates", () => {
  it("writes the in-app row but sends no push and no email without the notifications consent", async () => {
    const { userId } = await person();
    await addSub(userId);
    expect(await send(userId, "payment_failed")).toBe(true);
    expect(await rowsOf(userId)).toHaveLength(1);
    expect(push.send).not.toHaveBeenCalled();
    expect(emails).toEqual([]);
  });

  it("sends push and email with consent, emails only the three kinds, never twice, and stops on withdrawal", async () => {
    const { userId, email } = await person();
    await appendConsent(db(), userId, "notifications", true);
    await addSub(userId);
    await send(userId, "payment_failed", { orderId: "ORD-1" }, "ntf_once");
    expect(await send(userId, "payment_failed", { orderId: "ORD-1" }, "ntf_once")).toBe(false);
    expect(push.send).toHaveBeenCalledTimes(1);
    expect(emails).toHaveLength(1);
    expect(emails[0]).toMatchObject({ to: [email], subject: "Payment failed" });
    await send(userId, "line_live");
    expect(push.send).toHaveBeenCalledTimes(2);
    expect(emails).toHaveLength(1);

    await setConsent(db(), userId, "notifications", false);
    await send(userId, "payment_received");
    expect(push.send).toHaveBeenCalledTimes(2);
    expect(emails).toHaveLength(1);
  });

  it("skips email silently without a Resend key", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const { userId } = await person();
    await appendConsent(db(), userId, "notifications", true);
    expect(await send(userId, "payment_failed")).toBe(true);
    expect(emails).toEqual([]);
  });

  it("writes an offer only with marketing consent, and removes it on withdrawal", async () => {
    const { userId } = await person();
    await appendConsent(db(), userId, "notifications", true);
    await addSub(userId);
    expect(await send(userId, "offer_yearly", { percent: "10" })).toBe(false);
    expect(await rowsOf(userId)).toEqual([]);
    expect(push.send).not.toHaveBeenCalled();
    expect(emails).toEqual([]);
    await appendConsent(db(), userId, "marketing", true);
    expect(await send(userId, "offer_yearly", { percent: "10" })).toBe(true);
    expect(push.send).toHaveBeenCalledTimes(1);
    await setConsent(db(), userId, "marketing", false);
    expect(await rowsOf(userId)).toEqual([]);
  });

  it("writes a KYC fix-it notice only for a signed-in visitor with consent", async () => {
    const { b, userId } = await person();
    const check = () => b.call(kycPost, "/api/kyc/evaluate", { applicantId: "K02" });
    const first = await check();
    expect(first.body.overallStatus).not.toBe("Verified");
    expect(await rowsOf(userId)).toEqual([]);
    await appendConsent(db(), userId, "notifications", true);
    await check();
    await check();
    const rows = await rowsOf(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toMatch(/^kyc_/);
    expect((await inbox(b, "hi")).items[0].body).toContain((first.body.summaryReason as { hi: string }).hi.replace(/[.।\s]+$/, ""));
    expect((await new Browser(shop.auth).call(kycPost, "/api/kyc/evaluate", { applicantId: "K02" })).status).toBe(200);
  });
});

describe("push subscription lifecycle", () => {
  it("the real web-push library has the function the sender imports", async () => {
    const real = await vi.importActual<typeof import("web-push")>("web-push");
    expect(typeof real.sendNotification).toBe("function");
  });

  it("accepts only browser push services", async () => {
    for (const bad of ["http://fcm.googleapis.com/x", "https://localhost/x", "https://169.254.169.254/x", "https://evil.example/x", "https://fcm.googleapis.com.evil.example/x", "https://fcm.googleapis.com:8443/x"]) {
      expect(isPushEndpoint(bad), bad).toBe(false);
    }
    for (const good of ["https://fcm.googleapis.com/fcm/send/a", "https://updates.push.services.mozilla.com/wpush/v2/a", "https://web.push.apple.com/a", "https://db5p.notify.windows.com/w/?token=a"]) {
      expect(isPushEndpoint(good), good).toBe(true);
    }
    const { b, userId } = await person();
    const res = await b.call(pushPost, "/api/account/push", { op: "subscribe", consent: true, subscription: { ...subscription(), endpoint: "https://evil.example/x" } });
    expect(res.status).toBe(400);
    expect(await subsOf(userId)).toEqual([]);
  });

  it("needs an account and an explicit consent", async () => {
    const guest = new Browser(shop.auth);
    expect((await guest.call(pushPost, "/api/account/push", { op: "subscribe", consent: true, subscription: subscription() })).status).toBe(401);
    const { b } = await person();
    expect((await b.call(pushPost, "/api/account/push", { op: "subscribe", subscription: subscription() })).status).toBe(400);
    const settings = await pushGet(new NextRequest("http://localhost:3000/api/account/push", { headers: b.headers() }));
    expect(await settings.json()).toEqual({ ok: true, signedIn: true, publicKey: "test-public" });
  });

  it("subscribe records consent → delivery → unsubscribe, gone, withdrawal and account delete all remove it", async () => {
    const { b, userId } = await person();
    const device = subscription();
    const subscribe = () => b.call(pushPost, "/api/account/push", { op: "subscribe", consent: true, subscription: device });

    await subscribe();
    await subscribe();
    expect(await subsOf(userId)).toHaveLength(1);
    expect((await shop.db.select().from(s.consents).where(eq(s.consents.userId, userId))).filter((c) => c.purpose === "notifications" && c.granted)).toHaveLength(1);
    await send(userId, "install_booked", { orderId: "ORD-1", date: "2026-07-20" });
    expect(push.send).toHaveBeenCalledTimes(1);
    expect(push.send.mock.calls[0][0]).toEqual(device);
    expect(JSON.parse(push.send.mock.calls[0][1] as string)).toMatchObject({ title: "Installation booked", url: "/order/ORD-1" });

    await b.call(pushPost, "/api/account/push", { op: "unsubscribe", endpoint: device.endpoint });
    expect(await subsOf(userId)).toEqual([]);

    await subscribe();
    push.send.mockImplementationOnce(async () => {
      throw Object.assign(new Error("gone"), { statusCode: 410 });
    });
    expect(await send(userId, "line_live")).toBe(true);
    expect(await subsOf(userId)).toEqual([]);

    await subscribe();
    await setConsent(db(), userId, "notifications", false);
    expect(await subsOf(userId)).toEqual([]);

    await subscribe();
    await deleteAccount(db(), userId);
    expect(await subsOf(userId)).toEqual([]);
    expect(await rowsOf(userId)).toEqual([]);
  });

  it("moves a shared browser's subscription to whoever subscribed last", async () => {
    const first = await person();
    const second = await person();
    const device = subscription();
    for (const p of [first, second]) await p.b.call(pushPost, "/api/account/push", { op: "subscribe", consent: true, subscription: device });
    expect(await subsOf(first.userId)).toEqual([]);
    expect(await subsOf(second.userId)).toHaveLength(1);
  });
});

describe("inbox", () => {
  it("counts unread correctly, in the reader's language, for the owner only", async () => {
    const { b, userId } = await person();
    const other = await person();
    for (let i = 0; i < 3; i++) await send(userId, "line_live");
    await send(other.userId, "line_live");

    const all = await inbox(b);
    expect(all).toMatchObject({ signedIn: true, unread: 3 });
    expect(all.items).toHaveLength(3);
    expect((await inbox(b, "pa")).items[0].title).toBe("ਤੁਹਾਡਾ ਕਨੈਕਸ਼ਨ ਚਾਲੂ ਹੈ");

    await b.call(inboxPost, "/api/account/notifications", { op: "read", id: all.items[0].id });
    expect((await inbox(b)).unread).toBe(2);
    await other.b.call(inboxPost, "/api/account/notifications", { op: "read", id: all.items[1].id });
    expect((await inbox(b)).unread).toBe(2);
    await b.call(inboxPost, "/api/account/notifications", { op: "readAll" });
    expect((await inbox(b)).unread).toBe(0);
    expect((await inbox(other.b)).unread).toBe(1);

    const guest = new Browser(shop.auth);
    expect(await inbox(guest)).toMatchObject({ signedIn: false, unread: 0, items: [] });
    expect((await guest.call(inboxPost, "/api/account/notifications", { op: "readAll" })).status).toBe(401);
  });

  it("never links outside the app", async () => {
    const { b, userId } = await person();
    await shop.db.insert(s.notifications).values({ id: `ntf_ext_${userId}`, userId, kind: "other", title: "t", body: "b", link: "//evil.example" });
    expect((await inbox(b)).items[0].link).toBeNull();
  });
});

describe("saved quotes and reminders", () => {
  it("announces a saved quote, warns once before it expires, and sends the offer once a month", async () => {
    const { b, userId } = await person();
    await appendConsent(db(), userId, "save_progress", true);
    const quote = await signedQuoteFor(["P04"]);
    const saved = await b.call(quoteSavePost, "/api/account/quotes", { quoteToken: quote.quoteToken });
    expect(saved.status).toBe(200);
    expect((await rowsOf(userId)).map((r) => r.kind)).toEqual(["quote_saved"]);

    await runReminders(db());
    expect(await rowsOf(userId)).toHaveLength(1); // 14 days left, and no marketing consent
    const [row] = await shop.db.select().from(s.savedQuotes).where(eq(s.savedQuotes.userId, userId));
    const nearEnd = new Date(row.expiresAt.getTime() - 86_400_000);
    await runReminders(db(), nearEnd);
    await runReminders(db(), nearEnd);
    expect((await rowsOf(userId)).map((r) => r.kind).sort()).toEqual(["quote_expiring", "quote_saved"]);

    await b.addToCart("P04");
    await appendConsent(db(), userId, "marketing", true);
    await runReminders(db());
    await runReminders(db());
    expect((await rowsOf(userId)).filter((r) => r.kind === "offer_yearly")).toHaveLength(1);

    await setConsent(db(), userId, "save_progress", false);
    expect((await rowsOf(userId)).map((r) => r.kind)).toEqual(["offer_yearly"]);
  });
});
