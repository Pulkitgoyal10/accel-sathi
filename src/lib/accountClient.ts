/** Browser calls for sign-in. Contacts and codes go only in POST bodies, never in a URL or in storage. */
import {
  meResponseSchema,
  nudgeResponseSchema,
  resumeResponseSchema,
  sendResponseSchema,
  verifyResponseSchema,
  type AccountUser,
  type MeResponse,
  type NudgeResponse,
  type ResumeResponse,
} from "@/lib/accountContract";
import type { Locale } from "@/lib/i18n";

export type SignInError =
  | "INVALID_CONTACT"
  | "INVALID_OTP"
  | "OTP_EXPIRED"
  | "TOO_MANY_ATTEMPTS"
  | "RATE_LIMITED"
  | "PHONE_DEMO_ONLY"
  | "DELIVERY_UNAVAILABLE"
  | "UNKNOWN";

const KNOWN: readonly SignInError[] = [
  "INVALID_CONTACT",
  "INVALID_OTP",
  "OTP_EXPIRED",
  "TOO_MANY_ATTEMPTS",
  "RATE_LIMITED",
  "PHONE_DEMO_ONLY",
  "DELIVERY_UNAVAILABLE",
];

const json = (body: unknown, method = "POST"): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

async function errorOf(res: Response): Promise<SignInError> {
  const body = (await res.json().catch(() => null)) as { code?: unknown } | null;
  return KNOWN.find((k) => k === body?.code) ?? "UNKNOWN";
}

export async function fetchMe(): Promise<MeResponse | null> {
  try {
    const res = await fetch("/api/account/me", { cache: "no-store" });
    const parsed = meResponseSchema.safeParse(await res.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

let guest: Promise<void> | undefined;

/**
 * Gives this visitor an anonymous session (no personal data). Called on the first thing they do in
 * the journey, never on page load, so crawlers create nothing. One attempt per page; failure is
 * silent because the whole journey works without a session.
 */
export function ensureGuestSession(): Promise<void> {
  guest ??= (async () => {
    const me = await fetchMe();
    if (!me || me.signedIn || me.guest) return;
    await fetch("/api/auth/sign-in/anonymous", json({}));
  })().catch(() => undefined);
  return guest;
}

/** Tests only. */
export function _resetGuestSession(): void {
  guest = undefined;
}

export async function requestCode(
  channel: "email" | "phone",
  contact: string
): Promise<{ ok: true; demoCode?: string } | { ok: false; error: SignInError }> {
  try {
    // A guest session still being created must finish first, so sign-in can link it.
    await guest;
    const res = await fetch("/api/account/otp/send", json({ channel, contact, consent: true }));
    if (!res.ok) return { ok: false, error: await errorOf(res) };
    const parsed = sendResponseSchema.safeParse(await res.json());
    return parsed.success ? { ok: true, demoCode: parsed.data.demoCode } : { ok: false, error: "UNKNOWN" };
  } catch {
    return { ok: false, error: "UNKNOWN" };
  }
}

export async function submitCode(
  channel: "email" | "phone",
  contact: string,
  code: string,
  language: Locale
): Promise<{ ok: true; user: AccountUser } | { ok: false; error: SignInError }> {
  try {
    const res = await fetch("/api/account/otp/verify", json({ channel, contact, code, consent: true, language }));
    if (!res.ok) return { ok: false, error: await errorOf(res) };
    const parsed = verifyResponseSchema.safeParse(await res.json());
    return parsed.success ? { ok: true, user: parsed.data.user } : { ok: false, error: "UNKNOWN" };
  } catch {
    return { ok: false, error: "UNKNOWN" };
  }
}

export interface JourneySnapshot {
  step: number;
  answers?: {
    segment?: string;
    employeeCount?: number;
    numSites?: number;
    needsCategories?: string[];
    currentSetup?: string;
  };
  items: { id: string; qty: number }[];
}

/** True only when the server confirmed it stored the snapshot. */
export async function saveJourneyState(snapshot: JourneySnapshot): Promise<boolean> {
  try {
    const res = await fetch("/api/account/journey-state", json(snapshot, "PUT"));
    return res.ok;
  } catch {
    return false;
  }
}

export async function signOut(): Promise<boolean> {
  try {
    const res = await fetch("/api/auth/sign-out", json({}));
    // The next journey action may start a new guest session.
    if (res.ok) guest = undefined;
    return res.ok;
  } catch {
    return false;
  }
}

// ---- V3b: nudges, saved quotes, resume ----

/** Fired in this tab after sign-in or sign-out, so every part of the page can look again. */
export const ACCOUNT_EVENT = "accel:account-changed";
export function announceAccountChange(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(ACCOUNT_EVENT));
}

export interface NudgeQuestion {
  moments: ("quote_shown" | "quote_engaged" | "kyc_started" | "return_visit")[];
  addonChanges?: number;
  secondsOnQuote?: number;
  orderPlaced?: boolean;
}

/** Null when there is nothing to show, or nudges are unavailable: a nudge is never worth an error. */
export async function askNudge(question: NudgeQuestion): Promise<NudgeResponse["nudge"]> {
  try {
    await guest;
    const res = await fetch("/api/account/nudge", json(question));
    const parsed = nudgeResponseSchema.safeParse(await res.json());
    return parsed.success ? parsed.data.nudge : null;
  } catch {
    return null;
  }
}

/** True only when the server stored the quote. `keepalive` lets it finish while the page is being left. */
export async function saveQuoteToAccount(quoteToken: string, keepalive = false): Promise<boolean> {
  try {
    const res = await fetch("/api/account/quotes", { ...json({ quoteToken }), keepalive });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchResume(): Promise<ResumeResponse | null> {
  try {
    const res = await fetch("/api/account/resume", { cache: "no-store" });
    const parsed = resumeResponseSchema.safeParse(await res.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
