import { z } from "zod";

/**
 * The /api/verify contract (R5), shared by the route and the browser client.
 * No server-only imports here: the /verify page and R7's attack panel both use it.
 */

/** A compact JWS: three base64url parts. Anything else is a 400 before any crypto runs. */
export const VerifyRequestSchema = z.object({
  token: z.string().min(20).max(4000).regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/),
}).strict();

export const VERIFY_CODES = ["VERIFIED", "MISMATCH", "NOT_RECOMPUTABLE", "TOKEN_INVALID", "TOKEN_EXPIRED"] as const;
export type VerifyCode = (typeof VERIFY_CODES)[number];

export const VerifyItemSchema = z.object({
  id: z.string().regex(/^P\d{2}$/),
  name: z.string().min(1).max(120),
  qty: z.number().int().min(1),
  monthlyInr: z.number().int().min(0),
}).strict();

/**
 * Strict: any key outside this list fails the route's own output check.
 * `items`, `monthlyTotalInr` and `ruleCodes` come from the server's recompute (and the
 * signed token), never from an unverified payload: a tampered token returns none of them.
 */
export const VerifyResponseSchema = z.object({
  genuine: z.boolean(),
  recomputed: z.boolean(),
  matches: z.boolean(),
  code: z.enum(VERIFY_CODES),
  items: z.array(VerifyItemSchema).max(30),
  monthlyTotalInr: z.number().int().min(0).nullable(),
  ruleCodes: z.array(z.string().regex(/^R_[A-Z]+$/)).max(20),
  expiresAt: z.string().datetime().nullable(),
}).strict();

export type VerifyResponse = z.infer<typeof VerifyResponseSchema>;

/** The fragment key for a verify link: /verify#t=<token>. Never a query string. */
export const VERIFY_FRAGMENT_KEY = "t";

/** Builds the verify path for a token. The token sits in the fragment, so no server or proxy logs it. */
export function verifyPath(token: string): string {
  return `/verify#${VERIFY_FRAGMENT_KEY}=${token}`;
}

/** Reads a token from a location hash ("#t=..."); null when absent. */
export function tokenFromHash(hash: string): string | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const value = new URLSearchParams(raw).get(VERIFY_FRAGMENT_KEY);
  return value && value.trim() ? value.trim() : null;
}
