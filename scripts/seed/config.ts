/**
 * Seed configuration. One seed, one anchor date, one scale factor.
 * Scale changes COUNTS only; every share comes from aggregates.json via exact quota allocation,
 * so the shares are the same at SEED_SCALE=0.05 and SEED_SCALE=1.
 */
import { parseKey } from "../../src/server/db/crypto";

export const SEED = 20261125;

/** Fixed demo key, used only when PII_ENC_KEY is unset (so seeded hashes still work locally). */
const DEMO_KEY = Buffer.alloc(32, 0x5e);

export interface SeedConfig {
  seed: number;
  scale: number;
  /** "Today" for the demo (DEMO_TODAY, 2026-07-15). Anchors every Postgres timestamp. */
  today: Date;
  /** Anchor for Mongo doc_extractions.createdAt. Real "now" by default so the 30-day TTL keeps them. */
  docAnchor: Date;
  piiKey: Buffer;
  usingDemoKey: boolean;
}

export function makeConfig(over: Partial<SeedConfig> = {}): SeedConfig {
  const scale = over.scale ?? Number(process.env.SEED_SCALE ?? 1);
  if (!Number.isFinite(scale) || scale <= 0 || scale > 1) throw new Error("SEED_SCALE must be in (0, 1]");
  const rawKey = process.env.PII_ENC_KEY;
  return {
    seed: over.seed ?? SEED,
    scale,
    today: over.today ?? new Date(`${process.env.DEMO_TODAY ?? "2026-07-15"}T00:00:00Z`),
    docAnchor: over.docAnchor ?? (process.env.SEED_DOC_ANCHOR ? new Date(process.env.SEED_DOC_ANCHOR) : new Date()),
    piiKey: over.piiKey ?? (rawKey ? parseKey(rawKey) : DEMO_KEY),
    usingDemoKey: over.piiKey ? false : !rawKey,
  };
}

/** Scaled count (at least 1). */
export const count = (cfg: SeedConfig, base: number): number => Math.max(1, Math.round(base * cfg.scale));

/** Base volumes from plan/v2/MOCK_DATA_SPEC.md. */
export const VOLUMES = {
  profiles: 2000,
  registered: 600,
  quotes: 1800,
  orders: 3000,
  kyc: 400,
  handoffs: 150,
  events: 60000,
  audit: 500,
  docExtractions: 400,
  reviewsPerProduct: 6,
} as const;

export const DAY_MS = 86_400_000;
export const HISTORY_DAYS = 90;
export const WITH_SATHI_DAYS = 45; // days 45..0 are "with Sathi, simulated"
