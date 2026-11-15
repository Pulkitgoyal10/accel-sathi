import "server-only";

import { SignJWT, jwtVerify } from "jose";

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
  maskedGstin?: string;
  maskedUdyam?: string;
}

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
    maskedGstin: payload.maskedGstin,
    maskedUdyam: payload.maskedUdyam,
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
      payload: {
        orderId: String(payload.orderId ?? ""),
        bundleSummary: Array.isArray(payload.bundleSummary)
          ? (payload.bundleSummary as OrderItemSummary[])
          : [],
        monthlyTotalInr: Number(payload.monthlyTotalInr ?? 0),
        setupFeeInr: Number(payload.setupFeeInr ?? 0),
        contractMonths: Number(payload.contractMonths ?? 12),
        orderDateIso: String(payload.orderDateIso ?? ""),
        maskedGstin: payload.maskedGstin ? String(payload.maskedGstin) : undefined,
        maskedUdyam: payload.maskedUdyam ? String(payload.maskedUdyam) : undefined,
      },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Verification failed";
    return { valid: false, error: message };
  }
}
