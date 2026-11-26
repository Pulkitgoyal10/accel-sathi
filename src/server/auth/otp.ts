import "server-only";
import { eq } from "drizzle-orm";
import { decryptPII, encryptPII } from "../db/crypto";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { otpCapture, OTP_TTL_SECONDS, type Auth } from "./auth";
import { aliasFor, maskContact, type Channel, type Contact } from "./contact";
import { grantConsent } from "./consent";
import type { OtpMode } from "./demo";

export interface Deps {
  auth: Auth;
  db: AnyPgDb;
  mode: OtpMode;
  piiKey?: Buffer;
}

/** The address Better Auth knows this contact by: the existing account's, or a new stand-in. */
async function resolveAlias(db: AnyPgDb, contact: Contact): Promise<string> {
  const column = contact.channel === "email" ? s.users.emailHash : s.users.phoneHash;
  const [row] = await db.select({ email: s.users.email }).from(s.users).where(eq(column, contact.hash)).limit(1);
  return row?.email ?? aliasFor(contact.hash);
}

export type SendResult =
  | { ok: true; expiresInSeconds: number; demoCode?: string }
  | { ok: false; code: "PHONE_DEMO_ONLY" | "DELIVERY_UNAVAILABLE" };

/** The answer is the same whether or not an account exists for the contact. */
export async function sendCode(deps: Deps, contact: Contact, headers: Headers): Promise<SendResult> {
  if (deps.mode !== "demo") {
    // No SMS or email provider is wired up, so live mode cannot deliver a code and creates none.
    return { ok: false, code: contact.channel === "phone" ? "PHONE_DEMO_ONLY" : "DELIVERY_UNAVAILABLE" };
  }
  const email = await resolveAlias(deps.db, contact);
  const holder: { otp?: string } = {};
  await otpCapture.run(holder, () => deps.auth.api.sendVerificationOTP({ body: { email, type: "sign-in" }, headers }));
  if (!holder.otp) throw new Error("No code was generated");
  return { ok: true, expiresInSeconds: OTP_TTL_SECONDS, demoCode: holder.otp };
}

const VERIFY_ERRORS = ["INVALID_OTP", "OTP_EXPIRED", "TOO_MANY_ATTEMPTS"] as const;
export type VerifyErrorCode = (typeof VERIFY_ERRORS)[number];
export type VerifyResult =
  | { ok: true; userId: string; user: { name: string; contact: string }; setCookies: string[] }
  | { ok: false; code: VerifyErrorCode };

/** The caller must already have the visitor's consent to keep an account (the route requires it). */
export async function verifyCode(
  deps: Deps,
  contact: Contact,
  otp: string,
  language: "en" | "hi" | "pa",
  headers: Headers
): Promise<VerifyResult> {
  const before = await deps.auth.api.getSession({ headers });
  const email = await resolveAlias(deps.db, contact);
  const res = await deps.auth.api.signInEmailOTP({ body: { email, otp }, headers, asResponse: true });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const raw = (body as { code?: unknown } | null)?.code;
    const known = VERIFY_ERRORS.find((c) => c === raw);
    if (known) return { ok: false, code: known };
    throw new Error(`Sign-in failed with status ${res.status}`);
  }
  const userId = (body as { user: { id: string } }).user.id;

  const [user] = await deps.db.select().from(s.users).where(eq(s.users.id, userId));
  const patch: Partial<typeof s.users.$inferInsert> = {};
  if (contact.channel === "email" && !user.emailHash) {
    patch.emailHash = contact.hash;
    patch.emailEnc = encryptPII(contact.value, deps.piiKey);
  }
  if (contact.channel === "phone" && !user.phoneHash) {
    patch.phoneHash = contact.hash;
    patch.phoneEnc = encryptPII(contact.value, deps.piiKey);
  }
  // A new account takes the visitor's language; an existing one keeps its own.
  if (Object.keys(patch).length > 0) {
    await deps.db.update(s.users).set({ ...patch, language }).where(eq(s.users.id, userId));
  }
  await grantConsent(deps.db, userId, "save_progress");

  // Rotation: whatever session came in (guest or signed in) stops working. Linking already removed
  // a guest's user row; this also covers signing in again while signed in.
  if (before) await deps.db.delete(s.sessions).where(eq(s.sessions.id, before.session.id));

  return {
    ok: true,
    userId,
    user: { name: user.name, contact: maskContact(contact.channel, contact.value) },
    setCookies: res.headers.getSetCookie(),
  };
}

export interface Me {
  signedIn: boolean;
  guest: boolean;
  user?: { name: string; contact: string };
}

export async function describeSession(deps: Deps, headers: Headers): Promise<Me> {
  const session = await deps.auth.api.getSession({ headers });
  if (!session) return { signedIn: false, guest: false };
  const [user] = await deps.db.select().from(s.users).where(eq(s.users.id, session.user.id));
  if (!user) return { signedIn: false, guest: false };
  if (user.isAnonymous) return { signedIn: false, guest: true };
  const channel: Channel = user.emailEnc ? "email" : "phone";
  const enc = user.emailEnc ?? user.phoneEnc;
  let contact = "";
  if (enc) {
    const plain = decryptPII(enc, deps.piiKey);
    // Seeded phone numbers are stored already masked.
    contact = plain.includes("•") ? plain : maskContact(channel, plain);
  }
  return { signedIn: true, guest: false, user: { name: user.name, contact } };
}
