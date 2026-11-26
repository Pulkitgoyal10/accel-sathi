import "server-only";
import { z } from "zod";
import type { Product } from "@/domain/catalogue";
import { listingContentMapSchema, listingContentSchema, type ListingExtras } from "@/lib/productListing";
import { cached } from "./cache";
import { logSafe } from "./logSafe";
import { collectionsFor } from "./mongo/collections";
import { getDb } from "./mongo/client";
import { productTag } from "./revalidate";

/**
 * Content for the /products listing: one Mongo query for all products, behind the Redis
 * cache-aside helper (TTL 300 s, tagged per product). Prices and eligibility never pass through
 * here; the page takes those from the catalogue and src/domain.
 */
export const LISTING_TTL_SECONDS = 300;
export const LISTING_TAG = "products";
export const LISTING_CACHE_KEY = "catalogue:list:content:v1";

export const listingTags = (products: readonly Product[]) => [LISTING_TAG, ...products.map((p) => productTag(p.productId))];

const rowSchema = z.object({
  productId: z.string(),
  locale: listingContentSchema, // zod drops the description and FAQs: the cards do not need them
  images: z.array(z.object({ src: z.string(), blur: z.string().optional() })),
});
export type ListingRow = z.infer<typeof rowSchema>;
export type ListingLoader = () => Promise<ListingRow[]>;

export const loadListingRowsFromMongo: ListingLoader = async () => {
  const db = await getDb();
  const docs = await collectionsFor(db)
    .productContent.raw.find({}, { projection: { _id: 0, productId: 1, locale: 1, images: 1 } })
    .toArray();
  return docs.map((d) => rowSchema.parse(d));
};

/** Throws when the store cannot be read, so a failure is never cached. */
export async function loadListingExtras(
  products: readonly Product[],
  loader: ListingLoader = loadListingRowsFromMongo
): Promise<ListingExtras> {
  // One retry: a dropped connection is common enough, and getDb() opens a fresh one after a failure.
  const rows = await cached(LISTING_CACHE_KEY, LISTING_TTL_SECONDS, () => loader().catch(() => loader()), {
    tags: listingTags(products),
  });
  const byId = new Map(rows.map((r) => [r.productId, r]));
  return listingContentMapSchema.parse(
    Object.fromEntries(
      products.map((p) => {
        const row = byId.get(p.productId);
        const first = row?.images[0];
        return [
          p.productId,
          {
            content: row ? row.locale : null,
            image: { src: first?.src ?? fallbackImage(p.productId), blur: first?.blur ?? null },
          },
        ];
      })
    )
  );
}

/** The committed photo path is fixed per product, so photos still show without the content store. */
export const fallbackImage = (productId: string) => `/products/${productId}/1.webp`;

export function catalogueOnlyExtras(products: readonly Product[]): ListingExtras {
  return Object.fromEntries(
    products.map((p) => [p.productId, { content: null, image: { src: fallbackImage(p.productId), blur: null } }])
  );
}

export function logListingFailure(err: unknown): void {
  logSafe.warn("products: listing content load failed", { reason: err instanceof Error ? err.name : "unknown" });
}
