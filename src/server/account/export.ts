import "server-only";
import { decryptPII } from "../db/crypto";
import type { AnyPgDb } from "../db/types";
import { findExtractions } from "./extractions";
import { forUser } from "./forUser";
import { orderPlace } from "./orderPlace";

const iso = (d: Date | null) => (d ? d.toISOString() : null);
const rupees = (paise: number | null) => (paise === null ? null : paise / 100);

/**
 * "Download my data": everything held about this user. Every field is named here, so a new column
 * is never exported by accident. Left out on purpose: lookup hashes, ciphertext, session and payment
 * secrets, push keys and quote seals. The user's own email or phone is decrypted (it is theirs);
 * GSTIN and KYC fields stay masked, exactly as stored.
 */
export async function buildExport(db: AnyPgDb, userId: string, piiKey?: Buffer, now = new Date()) {
  const mine = forUser(db, userId);
  const user = await mine.user();
  if (!user) return null;
  const [profile, consents, journey, quotes, carts, cartItems, orders, children, notifications, push, kyc, handoffs, events, sessions] = await Promise.all([
    mine.businessProfile(),
    mine.consents(),
    mine.journey(),
    mine.quotes(10_000),
    mine.carts(),
    mine.cartItems(),
    mine.orders(),
    mine.orderChildren(),
    mine.notifications(),
    mine.pushSubscriptions(),
    mine.kycCases(),
    mine.handoffs(),
    mine.events(),
    mine.sessions(),
  ]);
  const extractions = await findExtractions(kyc.map((c) => c.id));

  return {
    exportedAt: now.toISOString(),
    note: "Accel Sathi demo with synthetic data. GSTIN and document fields are masked because only masked values are stored.",
    account: {
      id: user.id,
      name: user.name,
      email: user.emailEnc ? decryptPII(user.emailEnc, piiKey) : null,
      phone: user.phoneEnc ? decryptPII(user.phoneEnc, piiKey) : null,
      language: user.language,
      role: user.role,
      createdAt: iso(user.createdAt),
      demoData: user.source === "seed",
    },
    sessions: sessions.map((x) => ({ createdAt: iso(x.createdAt), expiresAt: iso(x.expiresAt) })),
    businessProfile: profile
      ? {
          segment: profile.segment,
          cityTier: profile.cityTier,
          employees: profile.employees,
          sites: profile.sites,
          hasGstin: profile.hasGstin,
          gstinStatus: profile.gstinStatus,
          gstinMasked: profile.gstinMasked,
          createdAt: iso(profile.createdAt),
        }
      : null,
    consents: consents.map((c) => ({ purpose: c.purpose, granted: c.granted, version: c.version, at: iso(c.createdAt), withdrawnAt: iso(c.withdrawnAt) })),
    savedJourney: journey ? { step: journey.step, answers: journey.answers, items: journey.items, updatedAt: iso(journey.updatedAt) } : null,
    savedQuotes: quotes.map((q) => ({
      id: q.id,
      items: q.items,
      businessAnswers: q.profile,
      monthlyTotalInr: rupees(q.monthlyTotalPaise),
      oneTimeSetupInr: rupees(q.oneTimeSetupPaise),
      contractMonths: q.contractMonths,
      status: q.status,
      savedAt: iso(q.createdAt),
      expiresAt: iso(q.expiresAt),
    })),
    carts: carts.map((c) => ({
      id: c.id,
      createdAt: iso(c.createdAt),
      items: cartItems.filter((i) => i.cartId === c.id).map((i) => ({ productId: i.productId, qty: i.qty, savedForLater: i.savedForLater })),
    })),
    orders: orders.map((o) => ({
      id: o.id,
      status: o.status,
      totalInr: rupees(o.totalPaise),
      ...orderPlace(o.details),
      cancelReason: o.cancelReason,
      createdAt: iso(o.createdAt),
      items: children.items.filter((i) => i.orderId === o.id).map((i) => ({ productId: i.productId, qty: i.qty, unitInr: rupees(i.unitPaise) })),
      timeline: children.events.filter((e) => e.orderId === o.id).map((e) => ({ status: e.status, at: iso(e.at), by: e.eventSource })),
      payments: children.payments
        .filter((p) => p.orderId === o.id)
        .map((p) => ({ provider: p.provider, method: p.method, status: p.status, amountInr: rupees(p.amountPaise), at: iso(p.createdAt) })),
    })),
    notifications: notifications.map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, link: n.link, readAt: iso(n.readAt), createdAt: iso(n.createdAt) })),
    pushSubscriptions: push.map((p) => ({ createdAt: iso(p.createdAt) })),
    kycCases: kyc.map((c) => ({ id: c.id, status: c.status, ruleCodes: c.ruleCodes, reviewerNote: c.reviewerNote, createdAt: iso(c.createdAt) })),
    documentExtractions: extractions.map((d) => ({ caseId: d.caseId, docType: d.docType, fields: d.fields, confidence: d.confidence, createdAt: iso(d.createdAt) })),
    handoffs: handoffs.map((h) => ({ id: h.id, reasonCode: h.reasonCode, brief: h.brief, status: h.status, createdAt: iso(h.createdAt) })),
    analyticsEvents: events.map((e) => ({ name: e.name, props: e.props, at: iso(e.at) })),
  };
}

export type AccountExport = NonNullable<Awaited<ReturnType<typeof buildExport>>>;
