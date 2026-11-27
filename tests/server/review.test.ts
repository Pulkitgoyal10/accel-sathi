// @vitest-environment node
/** V7b: only a reviewer can act, each decision adds one chained entry, and tampering is found. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { Browser, ORIGIN, startShop } from "../helpers/shop";
import * as s from "../../src/server/db/schema";
import { appendAudit } from "../../src/server/auditLog";
import { appendConsent } from "../../src/server/auth/consent";
import { _setExtractionsForTests } from "../../src/server/account/extractions";
import { _resetMemoryRateLimits } from "../../src/server/ratelimit";
import { _resetTemplateCache } from "../../src/server/notifications/templates";
import { GET as queueGet, POST as queuePost } from "../../src/app/api/console/review/route";
import { GET as verifyGet } from "../../src/app/api/audit/verify/route";

let shop: Awaited<ReturnType<typeof startShop>>;
let reviewer: Browser;
let owner: { browser: Browser; userId: string };
const db = () => shop.db as never;

beforeAll(async () => {
  shop = await startShop();
  reviewer = new Browser(shop.auth);
  const reviewerId = await reviewer.signIn("reviewer@example.test");
  await shop.db.update(s.users).set({ role: "reviewer" }).where(eq(s.users.id, reviewerId));
  const browser = new Browser(shop.auth);
  owner = { browser, userId: await browser.signIn("owner@example.test") };
  await appendConsent(db(), owner.userId, "notifications", true);
  await appendAudit(db(), { actor: "system", action: "kyc.evaluate", target: "case_a" }, new Date("2026-07-01T00:00:00Z"));
  for (const [id, day] of [["case_a", 1], ["case_b", 3], ["case_c", 2]] as const) {
    await shop.db.insert(s.kycCases).values({ id, userId: owner.userId, status: "NEEDS_REVIEW", ruleCodes: ["KYC_NAME_MATCH"], createdAt: new Date(`2026-07-0${day}T00:00:00Z`) });
  }
}, 60_000);
afterAll(async () => {
  _setExtractionsForTests(undefined);
  await shop.stop();
});
beforeEach(() => {
  _resetMemoryRateLimits();
  _resetTemplateCache();
  vi.stubEnv("MONGODB_URI", "");
  _setExtractionsForTests({ find: () => ({ toArray: async () => [] }) } as never);
});

const get = async (handler: typeof queueGet, b: Browser, path: string) => {
  const res = await handler(new NextRequest(`${ORIGIN}${path}`, { headers: b.headers() }));
  return { status: res.status, body: await res.json() };
};
const act = (b: Browser, body: unknown) => b.call(queuePost, "/api/console/review", body);
const audit = () => shop.db.select().from(s.auditLog);
const statusOf = async (id: string) => (await shop.db.select().from(s.kycCases).where(eq(s.kycCases.id, id)))[0].status;

describe("review queue", () => {
  it("hides everything from guests and ordinary users, and lets neither act", async () => {
    const before = (await audit()).length;
    for (const b of [new Browser(shop.auth), owner.browser]) {
      expect((await get(queueGet, b, "/api/console/review")).status).toBe(404);
      expect((await get(queueGet, b, "/api/console/review?id=case_a")).status).toBe(404);
      expect((await get(verifyGet, b, "/api/audit/verify")).status).toBe(404);
      expect((await act(b, { id: "case_a", action: "approve" })).status).toBe(404);
    }
    expect(await statusOf("case_a")).toBe("NEEDS_REVIEW");
    expect(await audit()).toHaveLength(before);
  });

  it("lists open cases oldest first, with history and no owner identity", async () => {
    const queue = await get(queueGet, reviewer, "/api/console/review");
    expect(queue.body.count).toBe(3);
    expect(queue.body.cases.map((c: { id: string }) => c.id)).toEqual(["case_a", "case_c", "case_b"]);
    const detail = await get(queueGet, reviewer, "/api/console/review?id=case_a");
    expect(detail.body.history.map((h: { action: string }) => h.action)).toEqual(["kyc.evaluate"]);
    expect(JSON.stringify([queue.body, detail.body])).not.toContain(owner.userId);
  });

  it("writes exactly one chained entry per decision, even when sent twice, and tells the owner", async () => {
    const before = (await audit()).length;
    const both = await Promise.all([act(reviewer, { id: "case_a", action: "approve" }), act(reviewer, { id: "case_a", action: "approve" })]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await act(reviewer, { id: "case_b", action: "request_fix" })).status).toBe(400); // a reason is required
    expect((await act(reviewer, { id: "case_b", action: "request_fix", reason: "unclear_image" })).status).toBe(200);
    expect((await act(reviewer, { id: "case_c", action: "reject", reason: "wrong_document" })).status).toBe(200);

    const rows = await audit();
    expect(rows).toHaveLength(before + 3);
    expect(rows.filter((r) => r.target === "case_a" && r.action === "kyc.approve")).toHaveLength(1);
    expect([await statusOf("case_a"), await statusOf("case_b"), await statusOf("case_c")]).toEqual(["PASSED", "FAILED", "FAILED"]);
    expect((await get(queueGet, reviewer, "/api/console/review")).body.count).toBe(0);

    const notices = await shop.db.select().from(s.notifications).where(eq(s.notifications.userId, owner.userId));
    expect(notices.map((n) => n.kind).sort()).toEqual(["kyc_failed", "kyc_needs_review", "kyc_passed"]);

    const check = await get(verifyGet, reviewer, "/api/audit/verify");
    expect(check.body).toEqual({ ok: true, intact: true, entries: rows.length });
  });

  it("reports the id of a row that was edited, and of the first row cut off by a removal", async () => {
    const rows = await audit();
    const edited = rows.find((r) => r.action === "kyc.approve")!;
    await shop.db.update(s.auditLog).set({ action: "kyc.reject" }).where(eq(s.auditLog.id, edited.id));
    expect((await get(verifyGet, reviewer, "/api/audit/verify")).body).toMatchObject({ intact: false, firstBadId: edited.id });
    await shop.db.update(s.auditLog).set({ action: edited.action }).where(eq(s.auditLog.id, edited.id));
    expect((await get(verifyGet, reviewer, "/api/audit/verify")).body.intact).toBe(true);

    const after = (await audit()).find((r) => r.prevHash === edited.hash)!;
    await shop.db.delete(s.auditLog).where(eq(s.auditLog.id, edited.id));
    expect((await get(verifyGet, reviewer, "/api/audit/verify")).body).toMatchObject({ intact: false, firstBadId: after.id });
  });
});
