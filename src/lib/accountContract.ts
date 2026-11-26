import { z } from "zod";

/** Shapes shared by the sign-in sheet and the /api/account routes. */
export const channelSchema = z.enum(["email", "phone"]);

export const sendRequestSchema = z.strictObject({
  channel: channelSchema,
  contact: z.string().min(3).max(254),
  /** The contact is only turned into an account if the visitor agreed to it. */
  consent: z.literal(true),
});

export const verifyRequestSchema = z.strictObject({
  channel: channelSchema,
  contact: z.string().min(3).max(254),
  code: z.string().regex(/^\d{6}$/),
  consent: z.literal(true),
  language: z.enum(["en", "hi", "pa"]),
});

const userSchema = z.object({ name: z.string(), contact: z.string() });

export const meResponseSchema = z.object({
  ok: z.literal(true),
  otpMode: z.enum(["demo", "live"]),
  signedIn: z.boolean(),
  guest: z.boolean(),
  user: userSchema.optional(),
});
export const sendResponseSchema = z.object({ ok: z.literal(true), expiresInSeconds: z.number(), demoCode: z.string().optional() });
export const verifyResponseSchema = z.object({ ok: z.literal(true), user: userSchema });

export type MeResponse = z.infer<typeof meResponseSchema>;
export type AccountUser = z.infer<typeof userSchema>;

// ---- V3b: nudges, saved quotes, resume ----
export const nudgeRequestSchema = z.strictObject({
  moments: z.array(z.enum(["quote_shown", "quote_engaged", "kyc_started", "checkout_started", "return_visit"])).min(1).max(3),
  addonChanges: z.number().int().min(0).max(100).default(0),
  secondsOnQuote: z.number().int().min(0).max(86_400).default(0),
  orderPlaced: z.boolean().default(false),
});
export const nudgeResponseSchema = z.object({
  ok: z.literal(true),
  nudge: z.object({ id: z.string(), required: z.boolean(), amountInr: z.number().optional() }).nullable(),
});

const quoteTokenField = z.string().min(20).max(4000).regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
/** Only the signed token is accepted: never items or a price. */
export const saveQuoteRequestSchema = z.strictObject({ quoteToken: quoteTokenField });

export const openQuoteRequestSchema = z.strictObject({ id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/) });

export const resumeResponseSchema = z.object({
  ok: z.literal(true),
  signedIn: z.boolean(),
  journey: z.object({ step: z.number().int().min(1).max(5) }).nullable(),
  quote: z.object({ id: z.string(), monthlyTotalInr: z.number(), savedOn: z.string(), demo: z.boolean() }).nullable(),
});

export type NudgeResponse = z.infer<typeof nudgeResponseSchema>;
export type ResumeResponse = z.infer<typeof resumeResponseSchema>;

// ---- V3c: account page and Privacy Center ----
export const CONSENT_KEYS = ["save_progress", "notifications", "analytics", "marketing"] as const;
export type ConsentKey = (typeof CONSENT_KEYS)[number];
const consentStatesSchema = z.strictObject({ save_progress: z.boolean(), notifications: z.boolean(), analytics: z.boolean(), marketing: z.boolean() });

export const consentRequestSchema = z.strictObject({ purpose: z.enum(CONSENT_KEYS), granted: z.boolean() });
export const consentResponseSchema = z.strictObject({ ok: z.literal(true), consents: consentStatesSchema });
export const exportRequestSchema = z.strictObject({});
export const deleteRequestSchema = z.strictObject({ confirm: z.literal("DELETE") });

export const overviewResponseSchema = z.strictObject({
  ok: z.literal(true),
  user: z.strictObject({ name: z.string(), contact: z.string() }),
  consents: consentStatesSchema,
  quotes: z.array(
    z.strictObject({
      id: z.string(),
      monthlyTotalInr: z.number(),
      savedOn: z.string(),
      demo: z.boolean(),
      expired: z.boolean(),
      items: z.array(z.strictObject({ name: z.string(), qty: z.number() })),
    })
  ),
  businessProfile: z
    .strictObject({
      segment: z.string().nullable(),
      employees: z.number().nullable(),
      sites: z.number().nullable(),
      hasGstin: z.boolean(),
      gstinStatus: z.string().nullable(),
      // Masked only: a full GSTIN would fail this check.
      gstinMasked: z.string().regex(/^\d{2}•{9}[0-9A-Z]{4}$/).nullable(),
      demo: z.boolean(),
    })
    .nullable(),
});
export type Overview = z.infer<typeof overviewResponseSchema>;
