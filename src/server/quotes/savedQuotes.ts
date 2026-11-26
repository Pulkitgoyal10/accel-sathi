import "server-only";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { ADDON_SLOTS, addonCandidates } from "@/domain/bundle";
import { getCatalogue, getProductById } from "@/server/data";
import { bundleOutcomes } from "@/server/decisionTrace";
import { issueQuoteToken, recomputeFromQuoteToken, SIGNED_PRICE_MODE } from "@/server/quoteIntegrity";
import { QuoteTokenPayloadSchema, QuoteTokenProfileSchema, verifyQuoteToken } from "@/server/tokens";
import { forUser } from "../account/forUser";
import type * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { logSafe } from "../logSafe";
import { notify } from "../notifications/notify";
import { sealSavedQuote } from "./seal";

export const SAVED_QUOTE_DAYS = 14;
const DAY_MS = 86_400_000;

export type Row = typeof s.savedQuotes.$inferSelect;

/** Seeded demo rows are dated around DEMO_TODAY; rows people create are dated by the real clock. */
function nowFor(row: Row, now: Date): Date {
  return row.source === "seed" ? new Date(`${process.env.DEMO_TODAY ?? "2026-07-15"}T00:00:00Z`) : now;
}
export const isExpired = (row: Row, now = new Date()) => row.status === "EXPIRED" || row.expiresAt <= nowFor(row, now);

export type SaveResult = { ok: true; id: string; monthlyTotalInr: number } | { ok: false; code: "QUOTE_INVALID" | "PRICES_CHANGED" };

/**
 * Saves a quote this server signed. The client sends only the token; items and totals come from
 * today's recompute. The token itself is not kept, only its hash.
 */
export async function saveQuote(db: AnyPgDb, userId: string, token: string, key?: Buffer, now = new Date()): Promise<SaveResult> {
  const check = await verifyQuoteToken(token);
  if (!check.valid || !check.payload) return { ok: false, code: "QUOTE_INVALID" };
  const result = recomputeFromQuoteToken(check.payload);
  if (!result.matches) return { ok: false, code: "PRICES_CHANGED" };

  const monthlyTotalInr = result.quote.monthlyTotalInr;
  const quoteTokenHash = createHash("sha256").update(token).digest("hex");
  const mine = forUser(db, userId);
  const existing = await mine.quoteByTokenHash(quoteTokenHash);
  if (existing) return { ok: true, id: existing.id, monthlyTotalInr };

  const fields = {
    id: `qt_${randomUUID()}`,
    quoteTokenHash,
    items: result.bundle.items.map((i) => ({ id: i.productId, qty: i.quantity })),
    profile: check.payload.profile,
    monthlyTotalPaise: Math.round(monthlyTotalInr * 100),
    oneTimeSetupPaise: Math.round(result.quote.oneTimeSetupInr * 100),
    contractMonths: result.quote.contractMonths,
    expiresAt: new Date(now.getTime() + SAVED_QUOTE_DAYS * DAY_MS),
  };
  await mine.addQuote({ ...fields, createdAt: now, seal: sealSavedQuote(fields, key) });
  // Written straight into the user's own rows (no outbox row naming the quote outlives a deletion).
  try {
    await notify(db, { id: `ntf_saved_${fields.id}`, userId, kind: "quote_saved", link: "/account", now });
  } catch (error) {
    logSafe.error("Writing the saved-quote notification failed", error);
  }
  return { ok: true, id: fields.id, monthlyTotalInr };
}

/** The newest quote of this user that has not expired. */
export async function latestQuote(db: AnyPgDb, userId: string, now = new Date()): Promise<Row | null> {
  const rows = await forUser(db, userId).quotes(10);
  return rows.find((r) => !isExpired(r, now)) ?? null;
}

const storedShape = z.object({
  items: QuoteTokenPayloadSchema.shape.items,
  profile: QuoteTokenProfileSchema,
  oneTimeSetupPaise: z.number().int().min(0),
  contractMonths: z.number().int().min(0),
  seal: z.string().regex(/^[0-9a-f]{64}$/),
});

/** The stored row, but only if nothing in it changed since this server sealed it. */
function unsealed(row: Row, key?: Buffer) {
  const parsed = storedShape.safeParse(row);
  if (!parsed.success) return null;
  const { seal, ...fields } = parsed.data;
  const expected = sealSavedQuote(
    { ...fields, id: row.id, quoteTokenHash: row.quoteTokenHash, monthlyTotalPaise: row.monthlyTotalPaise, expiresAt: row.expiresAt },
    key
  );
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(seal, "hex")) ? fields : null;
}

/**
 * Reopens a saved quote with the same two questions /verify asks: is it genuine (the seal), and do
 * today's rules and catalogue give the same items and totals (the shared recompute). Only then does
 * it return prices, with a fresh signed quote token. Returns null when this user has no such quote.
 */
export async function openQuote(db: AnyPgDb, userId: string, quoteId: string, traceId: string, key?: Buffer, now = new Date()) {
  const row = await forUser(db, userId).quote(quoteId);
  if (!row) return null;

  const refused = (genuine: boolean, reason: "TAMPERED" | "EXPIRED" | "PRICES_CHANGED") =>
    ({ ok: true as const, genuine, matches: false as const, reason });

  const stored = unsealed(row, key);
  if (!stored) return refused(false, "TAMPERED");
  if (isExpired(row, now)) return refused(true, "EXPIRED");

  const result = recomputeFromQuoteToken({
    profile: stored.profile,
    items: stored.items,
    monthlyTotalInr: row.monthlyTotalPaise / 100,
    oneTimeSetupInr: stored.oneTimeSetupPaise / 100,
    contractMonths: stored.contractMonths,
  });
  if (!result.matches) return refused(true, "PRICES_CHANGED");

  const catalogue = stored.items.map((i) => getProductById(i.id)).filter((p) => p !== null);
  const outcomes = bundleOutcomes(result.bundle, stored.profile, catalogue);
  const quoteToken = await issueQuoteToken(result.bundle, stored.profile, outcomes, traceId);
  return {
    ok: true as const,
    genuine: true,
    matches: true as const,
    profile: stored.profile,
    bundle: result.bundle,
    quote: result.quote,
    quoteToken,
    addons: addonCandidates(stored.profile, result.bundle, getCatalogue(), ADDON_SLOTS, SIGNED_PRICE_MODE),
  };
}
