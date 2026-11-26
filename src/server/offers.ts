import "server-only";
import { offerInputSchema, type OfferInput } from "@/domain/offers";
import { cached } from "./cache";
import { logSafe } from "./logSafe";
import { getDb } from "./mongo/client";

const OFFERS_TTL_SECONDS = 300;

async function loadFromMongo(): Promise<unknown[]> {
  const db = await getDb();
  return db.collection("offers").find({}, { projection: { _id: 0 } }).limit(50).toArray();
}

let loader: () => Promise<unknown[]> = loadFromMongo;

/** Tests only. */
export function _setOfferLoaderForTests(fake: (() => Promise<unknown[]>) | undefined): void {
  loader = fake ?? loadFromMongo;
}

/**
 * The campaign documents. A bad document is skipped, and a failing store means no campaigns:
 * prices never depend on any of this.
 */
export async function getOffers(): Promise<OfferInput[]> {
  try {
    const raw = await cached("offers:all", OFFERS_TTL_SECONDS, () => loader(), { tags: ["offers"] });
    return raw.flatMap((doc) => {
      const parsed = offerInputSchema.safeParse(doc);
      return parsed.success ? [parsed.data] : [];
    });
  } catch (error) {
    logSafe.warn("offers: load failed", { reason: error instanceof Error ? error.message : "unknown" });
    return [];
  }
}
