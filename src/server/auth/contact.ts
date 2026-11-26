import "server-only";
import { z } from "zod";
import { hashLookup } from "../db/crypto";

/**
 * Contacts never reach Better Auth. Each one is turned into a stand-in address
 * "<hashLookup(contact)>@pii.invalid", which is what Better Auth stores in users.email and
 * verifications.identifier. The .invalid domain can never receive mail (RFC 2606).
 */
export const PII_DOMAIN = "pii.invalid";

export type Channel = "email" | "phone";

export interface Contact {
  channel: Channel;
  /** Normalised: lower-case email, or +91XXXXXXXXXX. In memory only; never logged or stored as is. */
  value: string;
  hash: string;
}

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

/** Indian mobile numbers only: 10 digits starting 6-9, with or without +91 or a leading 0. */
export function normalisePhone(raw: string): string | null {
  const digits = raw.replace(/[\s()-]/g, "").replace(/^(?:\+91|91(?=\d{10}$)|0(?=\d{10}$))/, "");
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

export function parseContact(channel: Channel, raw: string, key?: Buffer): Contact | null {
  let value: string | null;
  if (channel === "email") {
    const r = emailSchema.safeParse(raw);
    value = r.success && !r.data.endsWith(`.${PII_DOMAIN}`) && !r.data.endsWith(`@${PII_DOMAIN}`) ? r.data : null;
  } else value = normalisePhone(raw);
  return value ? { channel, value, hash: hashLookup(value, key) } : null;
}

export const aliasFor = (hash: string): string => `${hash}@${PII_DOMAIN}`;

/** For display only: "r••••@demo.test" or "+91 •••••• 1234". */
export function maskContact(channel: Channel, value: string): string {
  if (channel === "phone") return `+91 •••••• ${value.slice(-4)}`;
  return `${value.slice(0, 1)}••••${value.slice(value.lastIndexOf("@"))}`;
}
