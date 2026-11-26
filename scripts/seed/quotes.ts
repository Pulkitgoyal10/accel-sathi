import type * as s from "../../src/server/db/schema";
import { toQuoteProfile } from "../../src/server/quoteIntegrity";
import { sealSavedQuote } from "../../src/server/quotes/seal";
import { count, DAY_MS, VOLUMES, type SeedConfig } from "./config";
import { priceForOrThrow, toBusinessProfile } from "./pricing";
import type { SeedProfile } from "./profiles";
import { allocate, fakerFor, pad, sha } from "./rng";

type Quote = typeof s.savedQuotes.$inferInsert;

export interface QuoteMeta {
  id: string;
  profile: SeedProfile;
  persona: boolean;
}
export interface QuotesOut {
  quotes: Quote[];
  meta: QuoteMeta[];
}

const QUOTE_LIFETIME_DAYS = 14;

/**
 * ~1,800 saved quotes. Spec says "1-3 per registered user", but 1,800 over 600 users only works at an
 * average of 3, so most users get 3 and some get 4. The total is exact; personas get exactly 1 each.
 */
export function buildQuotes(cfg: SeedConfig, profiles: SeedProfile[]): QuotesOut {
  const f = fakerFor(cfg.seed, "quotes");
  const target = count(cfg, VOLUMES.quotes);
  const personas = profiles.filter((p) => p.persona && p.persona !== "arjun");
  const pool = profiles.filter((p) => p.registered && !p.persona);
  const rem = Math.max(0, target - personas.length);

  const perUser = pool.map(() => Math.floor(rem / pool.length));
  let extra = rem - perUser.reduce((a, b) => a + b, 0);
  for (const i of f.helpers.shuffle(pool.map((_, i) => i))) {
    if (extra-- <= 0) break;
    perUser[i]++;
  }

  const owners: { p: SeedProfile; persona: boolean }[] = [
    ...personas.map((p) => ({ p, persona: true })),
    ...pool.flatMap((p, i) => Array.from({ length: perUser[i] }, () => ({ p, persona: false }))),
  ];

  const free = owners.filter((o) => !o.persona).length;
  const expiredFlags = allocate(f, free, [[true, 0.3], [false, 0.7]] as const);
  let k = 0;
  const quotes: Quote[] = [];
  const meta: QuoteMeta[] = [];
  owners.forEach((o, i) => {
    const expired = o.persona ? false : expiredFlags[k++];
    const ageDays = expired ? f.number.int({ min: QUOTE_LIFETIME_DAYS + 1, max: 89 }) : f.number.int({ min: 0, max: QUOTE_LIFETIME_DAYS - 1 });
    const createdAt = new Date(cfg.today.getTime() - ageDays * DAY_MS + f.number.int({ min: 8 * 3600, max: 20 * 3600 }) * 1000);
    const priced = priceForOrThrow(o.p, f);
    const id = `qt_${pad(i)}`;
    const fields = {
      id,
      quoteTokenHash: sha(`seed-quote:${id}`),
      items: priced.items.map((it) => ({ id: it.productId, qty: it.qty })),
      profile: toQuoteProfile(toBusinessProfile(o.p)),
      monthlyTotalPaise: priced.monthlyPaise,
      oneTimeSetupPaise: Math.round(priced.q.oneTimeSetupInr * 100),
      contractMonths: priced.q.contractMonths,
      expiresAt: new Date(createdAt.getTime() + QUOTE_LIFETIME_DAYS * DAY_MS),
    };
    quotes.push({
      ...fields,
      userId: o.p.userId,
      seal: sealSavedQuote(fields, cfg.piiKey),
      status: expired ? "EXPIRED" : "ACTIVE",
      createdAt,
      source: "seed",
    });
    meta.push({ id, profile: o.p, persona: o.persona });
  });
  return { quotes, meta };
}
