import "server-only";

/** The operations tabs of /console (V10a). Reviewer only; every action is added to the audit chain. */
import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { cached, invalidate } from "../cache";
import { appendAudit } from "../auditLog";
import { notify } from "../notifications/notify";
import { logSafe } from "../logSafe";
import { demoNow } from "../agent/now";
import { getProductById } from "../data";
import { DEMAND_SEGMENTS, getPopularity } from "../demandSignal";
import type { OpsAction, OpsData } from "@/lib/opsContract";

/** An unpaid order older than this is shown as stuck. */
export const STUCK_AFTER_MS = 15 * 60_000;
const KPI_TTL_S = 60;
const TAG = "console";
const ROWS = 25;

/** Seeded rows are dated around DEMO_TODAY, so their age is counted from that day. */
const stuckSql = (now: Date) => sql`${s.orders.status} = 'PENDING' and ${s.orders.createdAt} < case when ${s.orders.source} = 'seed' then ${new Date(demoNow().getTime() - STUCK_AFTER_MS).toISOString()}::timestamptz else ${new Date(now.getTime() - STUCK_AFTER_MS).toISOString()}::timestamptz end`;

const retryId = (orderId: string) => `ntf_retry_${orderId}`;

export async function countKpis(db: AnyPgDb, now = new Date()): Promise<OpsData["kpis"]> {
  const n = sql<number>`count(*)::int`;
  const one = async (query: Promise<{ n: number }[]>) => (await query)[0]?.n ?? 0;
  const [openHandoffs, claimedHandoffs, orders, stuckPending, failedPayments, reviewCases] = await Promise.all([
    one(db.select({ n }).from(s.handoffs).where(eq(s.handoffs.status, "OPEN"))),
    one(db.select({ n }).from(s.handoffs).where(eq(s.handoffs.status, "CLAIMED"))),
    one(db.select({ n }).from(s.orders)),
    one(db.select({ n }).from(s.orders).where(stuckSql(now))),
    one(db.select({ n }).from(s.payments).where(eq(s.payments.status, "failed"))),
    one(db.select({ n }).from(s.kycCases).where(eq(s.kycCases.status, "NEEDS_REVIEW"))),
  ]);
  return { openHandoffs, claimedHandoffs, orders, stuckPending, failedPayments, reviewCases };
}

async function popularity(): Promise<OpsData["popularity"]> {
  const totals = new Map<string, number>();
  for (const counts of await Promise.all(DEMAND_SEGMENTS.map((segment) => getPopularity(segment)))) {
    for (const [id, orders] of Object.entries(counts)) totals.set(id, (totals.get(id) ?? 0) + orders);
  }
  return [...totals]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .slice(0, 8)
    .map(([productId, orders]) => ({ productId, name: getProductById(productId)?.productName ?? productId, orders }));
}

export interface OpsFilter {
  status?: (typeof s.ORDER_STATUSES)[number] | null;
  segment?: string | null;
}

export async function opsData(db: AnyPgDb, filter: OpsFilter = {}, now = new Date()): Promise<Omit<OpsData, "ok">> {
  const segment = sql<string | null>`${s.orders.details} -> 'profile' ->> 'segment'`;
  const where: (SQL | undefined)[] = [
    filter.status ? eq(s.orders.status, filter.status) : undefined,
    filter.segment ? sql`${segment} = ${filter.segment}` : undefined,
  ];
  const [kpis, handoffs, orders, failures, top] = await Promise.all([
    cached("console:kpis", KPI_TTL_S, () => countKpis(db, now), { tags: [TAG] }),
    db
      .select()
      .from(s.handoffs)
      .where(inArray(s.handoffs.status, ["OPEN", "CLAIMED"]))
      // Claimed first (someone is on them), then the longest waiting.
      .orderBy(asc(s.handoffs.status), asc(s.handoffs.createdAt), asc(s.handoffs.id))
      .limit(ROWS),
    db
      .select({
        id: s.orders.id,
        status: s.orders.status,
        segment,
        totalPaise: s.orders.totalPaise,
        createdAt: s.orders.createdAt,
        stuck: sql<boolean>`(${stuckSql(now)})`,
        source: s.orders.source,
      })
      .from(s.orders)
      .where(and(...where))
      // Stuck orders come first, then the newest.
      .orderBy(sql`(${stuckSql(now)}) desc`, desc(s.orders.createdAt), desc(s.orders.id))
      .limit(ROWS),
    db
      .select()
      .from(s.payments)
      .where(eq(s.payments.status, "failed"))
      // Live failures before demo ones, newest first.
      .orderBy(asc(s.payments.source), desc(s.payments.createdAt), desc(s.payments.id))
      .limit(ROWS),
    popularity(),
  ]);
  const sent = new Set(
    failures.length === 0
      ? []
      : (
          await db
            .select({ id: s.notifications.id })
            .from(s.notifications)
            .where(inArray(s.notifications.id, failures.map((f) => retryId(f.orderId))))
        ).map((r) => r.id)
  );

  return {
    kpis,
    handoffs: handoffs.map((h) => ({
      id: h.id,
      reasonCode: h.reasonCode,
      brief: h.brief,
      status: h.status,
      createdAt: h.createdAt.toISOString(),
      demo: h.source === "seed",
    })),
    orders: orders.map((o) => ({
      id: o.id,
      status: o.status,
      segment: o.segment,
      totalInr: o.totalPaise / 100,
      createdAt: o.createdAt.toISOString(),
      stuck: o.stuck,
      demo: o.source === "seed",
    })),
    failures: failures.map((f) => ({
      paymentId: f.id,
      orderId: f.orderId,
      amountInr: f.amountPaise / 100,
      createdAt: f.createdAt.toISOString(),
      demo: f.source === "seed",
      sent: sent.has(retryId(f.orderId)),
    })),
    popularity: top,
  };
}

async function record(db: AnyPgDb, reviewerId: string, action: string, target: string, now: Date) {
  await appendAudit(db, { actor: `reviewer:${reviewerId}`, action, target }, now);
}

async function tell(db: AnyPgDb, n: Parameters<typeof notify>[1]) {
  try {
    await notify(db, n);
  } catch (error) {
    logSafe.error("Console notification failed", error);
  }
}

/**
 * claim: OPEN → CLAIMED. resolve: CLAIMED → CLOSED and tell the customer. retry_link: send the
 * owner of a failed payment a link back to checkout, once per order.
 * False means the row was not in a state that allows the action, so nothing was written.
 */
export async function runOpsAction(db: AnyPgDb, reviewerId: string, action: OpsAction, id: string, now = new Date()): Promise<boolean> {
  if (action === "retry_link") {
    const [row] = await db
      .select({ orderId: s.orders.id, userId: s.orders.userId })
      .from(s.payments)
      .innerJoin(s.orders, eq(s.orders.id, s.payments.orderId))
      .where(and(eq(s.payments.id, id), eq(s.payments.status, "failed")));
    if (!row?.userId) return false;
    const written = await notify(db, {
      id: retryId(row.orderId),
      userId: row.userId,
      kind: "payment_failed",
      vars: { orderId: row.orderId },
      link: "/checkout",
      now,
    });
    if (!written) return false;
    await record(db, reviewerId, "payment.retry_link", row.orderId, now);
  } else {
    const from = action === "claim" ? "OPEN" : "CLAIMED";
    const [changed] = await db
      .update(s.handoffs)
      .set({ status: action === "claim" ? "CLAIMED" : "CLOSED" })
      .where(and(eq(s.handoffs.id, id), eq(s.handoffs.status, from)))
      .returning({ userId: s.handoffs.userId });
    if (!changed) return false;
    await record(db, reviewerId, `handoff.${action}`, id, now);
    if (action === "resolve" && changed.userId) {
      await tell(db, { id: `ntf_handoff_${id}`, userId: changed.userId, kind: "handoff_closed", link: "/account", now });
    }
  }
  await invalidate(TAG);
  return true;
}
