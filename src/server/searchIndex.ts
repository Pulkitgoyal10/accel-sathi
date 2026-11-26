import "server-only";
import { z } from "zod";
import type { Product } from "@/domain/catalogue";
import type { Locale } from "@/lib/i18n";
import type { SearchIndexData } from "@/lib/searchIndexContract";
import { cached } from "./cache";
import { logSafe } from "./logSafe";
import { collectionsFor } from "./mongo/collections";
import { getDb } from "./mongo/client";
import { listingTags } from "./productListing";

export const SEARCH_TTL_SECONDS = 300;
export const SEARCH_CACHE_KEY = "catalogue:search:content:v1";

const localeText = z.object({ highlights: z.array(z.string()), faqs: z.array(z.object({ q: z.string(), a: z.string() })) });
const rowSchema = z.object({ productId: z.string(), locale: z.object({ en: localeText, hi: localeText, pa: localeText }) });
export type SearchRow = z.infer<typeof rowSchema>;
export type SearchLoader = () => Promise<SearchRow[]>;

export const loadSearchRowsFromMongo: SearchLoader = async () => {
  const db = await getDb();
  const docs = await collectionsFor(db)
    .productContent.raw.find({}, { projection: { _id: 0, productId: 1, locale: 1 } })
    .toArray();
  return docs.map((d) => rowSchema.parse(d));
};

/** Never throws: without the content store, the products are still searchable by name and category. */
export async function buildSearchData(
  catalogue: readonly Product[],
  lang: Locale,
  loader: SearchLoader = loadSearchRowsFromMongo
): Promise<SearchIndexData> {
  let rows: SearchRow[] | null = null;
  try {
    rows = await cached(SEARCH_CACHE_KEY, SEARCH_TTL_SECONDS, () => loader().catch(() => loader()), {
      tags: listingTags(catalogue),
    });
  } catch (err) {
    logSafe.warn("search: content load failed", { reason: err instanceof Error ? err.name : "unknown" });
  }
  const byId = new Map((rows ?? []).map((r) => [r.productId, r.locale[lang]]));
  return {
    ok: true,
    lang,
    products: catalogue.map((p) => ({
      productId: p.productId,
      name: p.productName,
      category: p.category,
      highlights: byId.get(p.productId)?.highlights ?? [],
    })),
    faqs: catalogue.flatMap((p) =>
      (byId.get(p.productId)?.faqs ?? []).map((f) => ({ productId: p.productId, productName: p.productName, q: f.q, a: f.a }))
    ),
    contentAvailable: rows !== null,
  };
}
