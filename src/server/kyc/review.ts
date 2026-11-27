import "server-only";

/** The human review queue (V7b). A reviewer sees masked fields only; every decision is chained. */
import { and, asc, eq } from "drizzle-orm";
import { getAuth, getAuthDb } from "../auth/auth";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { appendAudit } from "../auditLog";
import { findExtractions } from "../account/extractions";
import { notify } from "../notifications/notify";
import { logSafe } from "../logSafe";
import { demoNow } from "../agent/now";
import type { ReviewAction, ReviewDetail, ReviewReason, ReviewSummary } from "@/lib/reviewContract";
import type { NotificationKind } from "@/domain/notifications";

const DAY_MS = 86_400_000;

/** The signed-in reviewer, or null. The role is read from the database, never from the request. */
export async function reviewerAccount(headers: Headers): Promise<{ db: AnyPgDb; userId: string } | null> {
  if (!headers.get("cookie")?.includes("better-auth.session_token")) return null;
  const session = await getAuth().api.getSession({ headers });
  if (!session || session.user.isAnonymous) return null;
  const db = getAuthDb();
  const [user] = await db.select({ role: s.users.role }).from(s.users).where(eq(s.users.id, session.user.id));
  return user?.role === "reviewer" ? { db, userId: session.user.id } : null;
}

const columns = {
  id: s.kycCases.id,
  createdAt: s.kycCases.createdAt,
  ruleCodes: s.kycCases.ruleCodes,
  status: s.kycCases.status,
  source: s.kycCases.source,
  ownerName: s.users.name,
  ownerSource: s.users.source,
};
type Row = { id: string; createdAt: Date; ruleCodes: string[]; source: string; ownerName: string | null; ownerSource: string | null };

/** Seeded cases are dated around DEMO_TODAY, so their age is counted from that day, never below 0. */
function summary(row: Row, now: Date): ReviewSummary {
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    ageDays: Math.max(0, Math.floor(((row.source === "seed" ? demoNow() : now).getTime() - row.createdAt.getTime()) / DAY_MS)),
    ruleCodes: row.ruleCodes,
    demo: row.source === "seed",
    persona: row.ownerSource === "seed" && row.ownerName?.startsWith("Gurpreet") ? "Gurpreet" : null,
  };
}

/** Oldest first. */
export async function reviewQueue(db: AnyPgDb, now = new Date()): Promise<ReviewSummary[]> {
  const rows = await db
    .select(columns)
    .from(s.kycCases)
    .leftJoin(s.users, eq(s.users.id, s.kycCases.userId))
    .where(eq(s.kycCases.status, "NEEDS_REVIEW"))
    .orderBy(asc(s.kycCases.createdAt), asc(s.kycCases.id));
  return rows.map((r) => summary(r, now));
}

export async function reviewDetail(db: AnyPgDb, id: string, now = new Date()): Promise<Omit<ReviewDetail, "ok"> | null> {
  const [row] = await db.select(columns).from(s.kycCases).leftJoin(s.users, eq(s.users.id, s.kycCases.userId)).where(eq(s.kycCases.id, id));
  if (!row || row.status !== "NEEDS_REVIEW") return null;

  let extraction: Awaited<ReturnType<typeof findExtractions>>[number] | undefined;
  try {
    [extraction] = await findExtractions([id]);
  } catch (error) {
    logSafe.error("Reading extracted fields for review failed", error);
  }
  const history = await db.select().from(s.auditLog).where(eq(s.auditLog.target, id)).orderBy(asc(s.auditLog.at));

  return {
    case: summary(row, now),
    docType: extraction?.docType ?? null,
    fields: extraction
      ? Object.entries(extraction.fields).map(([name, value]) => ({ name, value, confidence: extraction.confidence[name] ?? null }))
      : [],
    history: history.map((h) => ({ at: h.at.toISOString(), action: h.action, by: h.actor.startsWith("reviewer:") ? "reviewer" : "system" })),
  };
}

const REASON_TEXT: Record<ReviewReason, { en: string; hi: string; pa: string }> = {
  unclear_image: { en: "please upload a clearer copy", hi: "कृपया साफ़ प्रति अपलोड करें", pa: "ਕਿਰਪਾ ਕਰਕੇ ਸਾਫ਼ ਕਾਪੀ ਅਪਲੋਡ ਕਰੋ" },
  name_mismatch: { en: "the names on your documents differ", hi: "आपके दस्तावेज़ों में नाम अलग हैं", pa: "ਤੁਹਾਡੇ ਦਸਤਾਵੇਜ਼ਾਂ ਵਿੱਚ ਨਾਮ ਵੱਖਰੇ ਹਨ" },
  old_address_proof: { en: "the address proof must be under 90 days old", hi: "पते का प्रमाण 90 दिन से पुराना नहीं होना चाहिए", pa: "ਪਤੇ ਦਾ ਸਬੂਤ 90 ਦਿਨ ਤੋਂ ਪੁਰਾਣਾ ਨਹੀਂ ਹੋਣਾ ਚਾਹੀਦਾ" },
  wrong_document: { en: "this is not the document we need", hi: "यह वह दस्तावेज़ नहीं है जो चाहिए", pa: "ਇਹ ਉਹ ਦਸਤਾਵੇਜ਼ ਨਹੀਂ ਹੈ ਜੋ ਚਾਹੀਦਾ ਹੈ" },
};

const OUTCOME: Record<ReviewAction, { status: "PASSED" | "FAILED"; kind: NotificationKind; note: string }> = {
  approve: { status: "PASSED", kind: "kyc_passed", note: "Approved." },
  // The schema has no "waiting for the customer" status: the case leaves the queue until a new upload reopens it.
  request_fix: { status: "FAILED", kind: "kyc_needs_review", note: "Fix requested." },
  reject: { status: "FAILED", kind: "kyc_failed", note: "Rejected." },
};

/**
 * Decides an open case. Only the request that changes NEEDS_REVIEW writes the audit entry, so two
 * clicks make one entry. Returns false when the case was not open.
 */
export async function decideCase(
  db: AnyPgDb,
  reviewerId: string,
  id: string,
  action: ReviewAction,
  reason: ReviewReason | undefined,
  now = new Date()
): Promise<boolean> {
  const outcome = OUTCOME[action];
  const note = action === "approve" || !reason ? outcome.note : `${outcome.note} ${REASON_TEXT[reason].en}.`;
  const [changed] = await db
    .update(s.kycCases)
    .set({ status: outcome.status, reviewerNote: note })
    .where(and(eq(s.kycCases.id, id), eq(s.kycCases.status, "NEEDS_REVIEW")))
    .returning({ userId: s.kycCases.userId });
  if (!changed) return false;

  try {
    await appendAudit(db, { actor: `reviewer:${reviewerId}`, action: `kyc.${action}`, target: id }, now);
  } catch (error) {
    // A decision without its audit entry must not stand.
    await db.update(s.kycCases).set({ status: "NEEDS_REVIEW", reviewerNote: null }).where(eq(s.kycCases.id, id));
    throw error;
  }

  if (changed.userId) {
    try {
      const text = reason ? REASON_TEXT[reason] : null;
      await notify(db, {
        id: `ntf_review_${id}_${now.getTime()}`,
        userId: changed.userId,
        kind: outcome.kind,
        vars: text ? { reason_en: text.en, reason_hi: text.hi, reason_pa: text.pa } : {},
        link: "/journey",
        now,
      });
    } catch (error) {
      logSafe.error("Notifying about a review decision failed", error);
    }
  }
  return true;
}
