import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHmac } from "node:crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { anonymous, emailOTP } from "better-auth/plugins";
import * as schema from "../db/schema";
import { getDb } from "../db/client";
import type { AnyPgDb } from "../db/types";
import { aliasFor, parseContact } from "./contact";
import { DEMO_PERSONA_CODE, DEMO_PERSONA_EMAILS, otpMode, type OtpMode } from "./demo";
import { linkAnonymousData } from "./link";

export const OTP_LENGTH = 6;
export const OTP_TTL_SECONDS = 10 * 60;
export const OTP_MAX_TRIES = 5;

/**
 * Carries the freshly generated code from Better Auth back to our send route (to show it in demo
 * mode). Per request; the code is never stored in plain text and never logged.
 */
export const otpCapture = new AsyncLocalStorage<{ otp?: string }>();

export interface AuthOptions {
  db: AnyPgDb;
  secret: string;
  baseURL: string;
  trustedOrigins?: string[];
  secureCookies: boolean;
  /** Read on every send, so a changed env var takes effect at once. */
  mode: () => OtpMode;
  piiKey?: Buffer;
}

export function createAuth(opts: AuthOptions) {
  // A 6-digit code has too little entropy for a plain hash: key it, so a database copy is not enough.
  const hashOtp = async (otp: string) => createHmac("sha256", opts.secret).update(`otp:${otp}`).digest("base64url");
  let personaAliases: Set<string> | undefined;
  const isPersona = (alias: string) => {
    personaAliases ??= new Set(DEMO_PERSONA_EMAILS.map((e) => aliasFor(parseContact("email", e, opts.piiKey)!.hash)));
    return personaAliases.has(alias);
  };

  return betterAuth({
    appName: "Accel Sathi",
    secret: opts.secret,
    baseURL: opts.baseURL,
    trustedOrigins: opts.trustedOrigins,
    telemetry: { enabled: false },
    database: drizzleAdapter(opts.db as never, {
      provider: "pg",
      schema: { user: schema.users, session: schema.sessions, account: schema.accounts, verification: schema.verifications },
    }),
    // Our routes apply the shared Upstash limiter (src/server/ratelimit.ts).
    rateLimit: { enabled: false },
    advanced: {
      useSecureCookies: opts.secureCookies,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: opts.secureCookies },
    },
    databaseHooks: {
      session: {
        // Minimal PII: no IP address and no browser string is ever stored.
        create: { before: async (session) => ({ data: { ...session, ipAddress: null, userAgent: null } }) },
      },
    },
    plugins: [
      anonymous({
        generateName: () => "Anonymous",
        // Runs before the anonymous user is deleted. If it throws, the anonymous user and its rows are kept.
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          await linkAnonymousData(opts.db, anonymousUser.user.id, newUser.user.id);
        },
      }),
      emailOTP({
        otpLength: OTP_LENGTH,
        expiresIn: OTP_TTL_SECONDS,
        allowedAttempts: OTP_MAX_TRIES,
        storeOTP: { hash: hashOtp },
        generateOTP: ({ email, type }) =>
          type === "sign-in" && opts.mode() === "demo" && isPersona(email) ? DEMO_PERSONA_CODE : undefined,
        sendVerificationOTP: async ({ otp }) => {
          const holder = otpCapture.getStore();
          if (holder) holder.otp = otp;
        },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

let cached: Auth | undefined;
let override: Auth | undefined;
let dbOverride: AnyPgDb | undefined;

export function getAuth(): Auth {
  if (override) return override;
  if (cached) return cached;
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;
  if (!secret || !baseURL) throw new Error("BETTER_AUTH_SECRET and BETTER_AUTH_URL must be set (see plan/v2/SETUP_ACCOUNTS.md)");
  // Vercel preview deployments have their own hostnames.
  const previews = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].filter(Boolean).map((h) => `https://${h}`);
  cached = createAuth({
    db: getDb() as unknown as AnyPgDb,
    secret,
    baseURL,
    trustedOrigins: previews,
    secureCookies: process.env.NODE_ENV === "production",
    mode: () => otpMode(),
  });
  return cached;
}

/** The same database the auth instance uses, for our own account routes. */
export const getAuthDb = (): AnyPgDb => dbOverride ?? (getDb() as unknown as AnyPgDb);

/** Tests only. */
export function _setAuthForTests(auth: Auth | undefined, db: AnyPgDb | undefined): void {
  override = auth;
  dbOverride = db;
}
