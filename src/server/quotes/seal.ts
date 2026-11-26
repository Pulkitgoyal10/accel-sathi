/**
 * The seal over a saved quote's fields. No "server-only" import: the seed scripts seal the demo quotes
 * with the same function, so a seeded quote reopens exactly like a live one.
 */
import { sealRecord } from "../db/crypto";

export interface SealedFields {
  id: string;
  quoteTokenHash: string;
  items: { id: string; qty: number }[];
  profile: Record<string, unknown>;
  monthlyTotalPaise: number;
  oneTimeSetupPaise: number;
  contractMonths: number;
  expiresAt: Date;
}

/** Object keys sorted at every level: Postgres jsonb does not keep their order. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

export function sealSavedQuote(f: SealedFields, key?: Buffer): string {
  return sealRecord(
    canonical({
      id: f.id,
      quoteTokenHash: f.quoteTokenHash,
      items: f.items,
      profile: f.profile,
      monthlyTotalPaise: f.monthlyTotalPaise,
      oneTimeSetupPaise: f.oneTimeSetupPaise,
      contractMonths: f.contractMonths,
      expiresAt: f.expiresAt.toISOString(),
    }),
    key
  );
}
