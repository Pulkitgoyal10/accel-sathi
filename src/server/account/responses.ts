import "server-only";
import { z } from "zod";

/**
 * Output checks for the routes that return a user's data. Every object is strict: a field that is not
 * listed here cannot leave the server, even if the code building the answer picks it up by mistake.
 */
const at = z.string().datetime();
const maybeAt = at.nullable();
const text = z.string();
const money = z.number();
const lines = z.array(z.strictObject({ productId: text, qty: z.number().int(), unitInr: money.nullable() }));
const timeline = z.array(z.strictObject({ status: text, at: maybeAt, by: text }));
const payments = z.array(z.strictObject({ provider: text, method: text, status: text, amountInr: money.nullable(), at: maybeAt }));

const order = z.strictObject({
  id: text,
  status: text,
  totalInr: money.nullable(),
  billing: text.nullable(),
  install: z.strictObject({ city: text, area: text }).nullable(),
  cancelReason: text.nullable(),
  createdAt: maybeAt,
  items: lines,
  timeline,
  payments,
});
const notification = z.strictObject({ id: text, kind: text, title: text, body: text, link: text.nullable(), readAt: maybeAt, createdAt: maybeAt });

export const orderResponseSchema = z.strictObject({
  ok: z.literal(true),
  order,
  /** Set while the order still waits for its payment. */
  payUrl: text.nullable(),
  /** A signed link that lets anyone holding it check the price on /verify. */
  verifyUrl: text.nullable(),
  /** The simulated installation timeline. */
  milestones: z.array(z.strictObject({ stageId: text, date: text })),
});
export const notificationResponseSchema = z.strictObject({ ok: z.literal(true), notification });

export const exportSchema = z.strictObject({
  exportedAt: at,
  note: text,
  account: z.strictObject({
    id: text,
    name: text,
    email: text.nullable(),
    phone: text.nullable(),
    language: text,
    role: text,
    createdAt: maybeAt,
    demoData: z.boolean(),
  }),
  sessions: z.array(z.strictObject({ createdAt: maybeAt, expiresAt: maybeAt })),
  businessProfile: z
    .strictObject({
      segment: text.nullable(),
      cityTier: text.nullable(),
      employees: z.number().nullable(),
      sites: z.number().nullable(),
      hasGstin: z.boolean(),
      gstinStatus: text.nullable(),
      // Never a full GSTIN: the middle must be bullets.
      gstinMasked: z.string().regex(/^\d{2}•{9}[0-9A-Z]{4}$/).nullable(),
      createdAt: maybeAt,
    })
    .nullable(),
  consents: z.array(z.strictObject({ purpose: text, granted: z.boolean(), version: text, at: maybeAt, withdrawnAt: maybeAt })),
  savedJourney: z.strictObject({ step: z.number(), answers: z.unknown(), items: z.unknown(), updatedAt: maybeAt }).nullable(),
  savedQuotes: z.array(
    z.strictObject({
      id: text,
      items: z.unknown(),
      businessAnswers: z.unknown(),
      monthlyTotalInr: money.nullable(),
      oneTimeSetupInr: money.nullable(),
      contractMonths: z.number().nullable(),
      status: text,
      savedAt: maybeAt,
      expiresAt: maybeAt,
    })
  ),
  carts: z.array(z.strictObject({ id: text, createdAt: maybeAt, items: z.array(z.strictObject({ productId: text, qty: z.number(), savedForLater: z.boolean() })) })),
  orders: z.array(order),
  notifications: z.array(notification),
  pushSubscriptions: z.array(z.strictObject({ createdAt: maybeAt })),
  kycCases: z.array(z.strictObject({ id: text, status: text, ruleCodes: z.array(text), reviewerNote: text.nullable(), createdAt: maybeAt })),
  documentExtractions: z.array(
    z.strictObject({ caseId: text, docType: text, fields: z.record(text, text), confidence: z.record(text, z.number()), createdAt: z.union([at, z.date()]) })
  ),
  handoffs: z.array(z.strictObject({ id: text, reasonCode: text, brief: text, status: text, createdAt: maybeAt })),
  analyticsEvents: z.array(z.strictObject({ name: text, props: z.unknown(), at: maybeAt })),
});
