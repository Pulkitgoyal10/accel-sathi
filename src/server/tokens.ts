import "server-only";

import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";

export interface ConsentTokenClaims {
  purposes: string[];
  language: "en" | "hi" | "pa";
  iat?: number;
  exp?: number;
}

export interface OrderItemSummary {
  id: string;
  qty: number;
}

export interface OrderTokenPayload {
  orderId: string;
  bundleSummary: OrderItemSummary[];
  monthlyTotalInr: number;
  setupFeeInr: number;
  contractMonths: number;
  orderDateIso: string;
  billing: "monthly" | "yearly";
  /** Enums-only profile from the quote token, so /api/verify can recompute an order (R5). */
  profile?: QuoteTokenProfile;
  /** Rule IDs the quote carried; signed, so /api/verify can show them. */
  ruleCodes?: string[];
}

// --- Quote token ------------------------------------------------------------

export const QUOTE_SEGMENTS = ["micro", "prof", "multi", "mfg"] as const;
export const QUOTE_GSTIN_STATUSES = ["Active", "Cancelled", "Suspended", "NotFound"] as const;

/**
 * The minimal profile buildBundle needs to recompute a quote. Enums and integers only:
 * no names, no free text, no GSTIN or Udyam (masked or not).
 */
export const QuoteTokenProfileSchema = z.object({
  cityTier: z.number().int().min(1).max(2),
  employeeCount: z.number().int().min(1).max(500),
  numSites: z.number().int().min(1).max(100),
  hasGstin: z.boolean(),
  gstinStatus: z.enum(QUOTE_GSTIN_STATUSES).nullable(),
  segment: z.enum(QUOTE_SEGMENTS).optional(),
}).strict();

export const RuleCodesSchema = z.array(z.string().regex(/^R_[A-Z]+$/)).max(20);

export const QuoteTokenPayloadSchema = z.object({
  v: z.literal(1),
  profile: QuoteTokenProfileSchema,
  items: z.array(z.object({
    id: z.string().regex(/^P\d{2}$/),
    qty: z.number().int().min(1).max(1000),
  }).strict()).min(1).max(30),
  monthlyTotalInr: z.number().int().min(0),
  oneTimeSetupInr: z.number().int().min(0),
  contractMonths: z.number().int().min(0).max(120),
  maxTypicalInstallDays: z.number().int().min(0).max(365),
  ruleCodes: RuleCodesSchema,
  traceId: z.string().regex(/^[A-Za-z0-9-]{1,64}$/),
}).strict();

export type QuoteTokenProfile = z.infer<typeof QuoteTokenProfileSchema>;
export type QuoteTokenPayload = z.infer<typeof QuoteTokenPayloadSchema>;

/**
 * Retrieves the cryptographic secret key for HS256 signing.
 * Fails closed in production if TOKEN_SECRET is missing or under 32 characters.
 */
function getSecretKey(): Uint8Array {
  const secret = process.env.TOKEN_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SECURITY ERROR: TOKEN_SECRET must be configured in production (minimum 32 characters).");
    }
    // Safe deterministic development secret
    return new TextEncoder().encode("demo-dev-token-secret-at-least-32-chars-long-2026");
  }
  if (secret.length < 32 && process.env.NODE_ENV === "production") {
    throw new Error("SECURITY ERROR: TOKEN_SECRET must be at least 32 characters long in production.");
  }
  return new TextEncoder().encode(secret);
}

/**
 * Signs a consent token after user explicitly accepts DPDP purposes.
 * Expiry: 2 hours.
 * Contains no names, no full personal identifiers.
 */
export async function signConsentToken(
  purposes: string[],
  language: "en" | "hi" | "pa" = "en"
): Promise<string> {
  const key = getSecretKey();
  return await new SignJWT({
    purposes,
    language,
    typ: "consent",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(key);
}

/**
 * Verifies and decodes a consent token.
 */
export async function verifyConsentToken(
  token: string
): Promise<{ valid: boolean; claims?: ConsentTokenClaims; error?: string }> {
  try {
    const key = getSecretKey();
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
    });

    if (payload.typ !== "consent") {
      return { valid: false, error: "Invalid token type" };
    }

    return {
      valid: true,
      claims: {
        purposes: Array.isArray(payload.purposes) ? (payload.purposes as string[]) : [],
        language: (payload.language as "en" | "hi" | "pa") ?? "en",
        iat: payload.iat,
        exp: payload.exp,
      },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Verification failed";
    return { valid: false, error: message };
  }
}

/**
 * Signs an order token representing an accepted quote.
 * Expiry: 72 hours.
 * Contains no customer names, no street addresses, no unmasked identifiers.
 */
export async function signOrderToken(payload: OrderTokenPayload): Promise<string> {
  const key = getSecretKey();
  return await new SignJWT({
    orderId: payload.orderId,
    bundleSummary: payload.bundleSummary,
    monthlyTotalInr: payload.monthlyTotalInr,
    setupFeeInr: payload.setupFeeInr,
    contractMonths: payload.contractMonths,
    orderDateIso: payload.orderDateIso,
    billing: payload.billing,
    ...(payload.profile ? { profile: QuoteTokenProfileSchema.parse(payload.profile) } : {}),
    ...(payload.ruleCodes ? { ruleCodes: RuleCodesSchema.parse(payload.ruleCodes) } : {}),
    typ: "order",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("72h")
    .sign(key);
}

/**
 * Verifies and decodes an order token.
 */
export async function verifyOrderToken(
  token: string
): Promise<{ valid: boolean; payload?: OrderTokenPayload; error?: string }> {
  try {
    const key = getSecretKey();
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
    });

    if (payload.typ !== "order") {
      return { valid: false, error: "Invalid token type" };
    }

    return {
      valid: true,
      payload: orderPayloadFrom(payload),
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Verification failed";
    return { valid: false, error: message };
  }
}

/** Reads the order claims of an already-verified JWT payload. */
function orderPayloadFrom(payload: Record<string, unknown>): OrderTokenPayload {
  const profile = QuoteTokenProfileSchema.safeParse(payload.profile);
  const ruleCodes = RuleCodesSchema.safeParse(payload.ruleCodes);
  return {
        orderId: String(payload.orderId ?? ""),
        bundleSummary: Array.isArray(payload.bundleSummary)
          ? (payload.bundleSummary as OrderItemSummary[])
          : [],
        monthlyTotalInr: Number(payload.monthlyTotalInr ?? 0),
        setupFeeInr: Number(payload.setupFeeInr ?? 0),
        contractMonths: Number(payload.contractMonths ?? 12),
        orderDateIso: String(payload.orderDateIso ?? ""),
        billing: payload.billing === "yearly" ? "yearly" : "monthly",
        ...(profile.success ? { profile: profile.data } : {}),
        ...(ruleCodes.success ? { ruleCodes: ruleCodes.data } : {}),
  };
}

/**
 * Signs a quote token: the exact items, quantities and totals the rules produced.
 * Expiry: 2 hours. /api/order verifies it and recomputes; it never trusts a client price.
 */
export async function signQuoteToken(payload: QuoteTokenPayload): Promise<string> {
  const key = getSecretKey();
  const parsed = QuoteTokenPayloadSchema.parse(payload);
  return await new SignJWT({ ...parsed, typ: "quote" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(key);
}

/**
 * Verifies and decodes a quote token. Rejects any other token type and any payload
 * that does not match the strict schema.
 */
export async function verifyQuoteToken(
  token: string
): Promise<{ valid: boolean; payload?: QuoteTokenPayload; error?: string }> {
  try {
    const key = getSecretKey();
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    if (payload.typ !== "quote") {
      return { valid: false, error: "Invalid token type" };
    }
    const { typ: _typ, iat: _iat, exp: _exp, ...rest } = payload;
    const parsed = QuoteTokenPayloadSchema.safeParse(rest);
    if (!parsed.success) {
      return { valid: false, error: "Invalid quote payload" };
    }
    return { valid: true, payload: parsed.data };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Verification failed";
    return { valid: false, error: message };
  }
}

// --- Receipt verification (R5) ----------------------------------------------

export type ReceiptTokenCheck =
  | { status: "ok"; kind: "quote"; payload: QuoteTokenPayload; expiresAt: string }
  | { status: "ok"; kind: "order"; payload: OrderTokenPayload; expiresAt: string }
  | { status: "expired" }
  | { status: "invalid" };

/**
 * Verifies a quote OR order token for /api/verify. One signature check; the caller learns
 * only ok / expired / invalid. jose checks the signature before the expiry, so "expired"
 * means the token was ours but is no longer valid. A tampered token is always "invalid",
 * and none of its claims are returned.
 */
export async function verifyReceiptToken(token: string): Promise<ReceiptTokenCheck> {
  try {
    const key = getSecretKey();
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    if (typeof payload.exp !== "number") return { status: "invalid" };
    const expiresAt = new Date(payload.exp * 1000).toISOString();
    if (payload.typ === "quote") {
      const { typ: _typ, iat: _iat, exp: _exp, ...rest } = payload;
      const parsed = QuoteTokenPayloadSchema.safeParse(rest);
      return parsed.success ? { status: "ok", kind: "quote", payload: parsed.data, expiresAt } : { status: "invalid" };
    }
    if (payload.typ === "order") {
      return { status: "ok", kind: "order", payload: orderPayloadFrom(payload), expiresAt };
    }
    return { status: "invalid" };
  } catch (err: unknown) {
    const code = (err as { code?: unknown } | null)?.code;
    return code === "ERR_JWT_EXPIRED" ? { status: "expired" } : { status: "invalid" };
  }
}
