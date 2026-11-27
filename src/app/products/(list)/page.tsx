import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { ProductsExplorer } from "@/components/products/ProductsExplorer";
import type { ListingExtras } from "@/lib/productListing";
import { getCatalogue } from "@/server/data";
import { DEMAND_SEGMENTS, getPopularity, getTodayCounts, withTimeout, type DemandSegment } from "@/server/demandSignal";
import {
  catalogueOnlyExtras,
  listingTags,
  loadListingExtras,
  logListingFailure,
  LISTING_TTL_SECONDS,
} from "@/server/productListing";

export const metadata: Metadata = {
  title: "Products",
  description: "Business connectivity, communication, cloud, security and IoT products, with one catalogue price each.",
};

const CONTENT_TIMEOUT_MS = 8000;

/**
 * The HTML is rendered per request (the CSP nonce needs that), so the "ISR" part is the data:
 * product content is revalidated every 300 s and by tag (revalidateProduct busts it).
 * A failed load throws, so it is never cached.
 */
async function getExtras(): Promise<{ extras: ListingExtras; contentFailed: boolean }> {
  const catalogue = getCatalogue();
  const load = unstable_cache(() => loadListingExtras(catalogue), ["products-listing-content-v1"], {
    revalidate: LISTING_TTL_SECONDS,
    tags: listingTags(catalogue),
  });
  try {
    return { extras: await withTimeout(load(), CONTENT_TIMEOUT_MS), contentFailed: false };
  } catch (err) {
    logListingFailure(err);
    return { extras: catalogueOnlyExtras(catalogue), contentFailed: true };
  }
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { nogstin, category } = await searchParams;
  // Live counts are read on every request; getPopularity never throws.
  const [{ extras, contentFailed }, todayCounts, ...bySegment] = await Promise.all([
    getExtras(),
    getTodayCounts(),
    ...DEMAND_SEGMENTS.map((s) => getPopularity(s)),
  ]);
  const popularity = Object.fromEntries(DEMAND_SEGMENTS.map((s, i) => [s, bySegment[i]])) as Record<
    DemandSegment,
    Record<string, number>
  >;

  return (
    <ProductsExplorer
      products={getCatalogue()}
      extras={extras}
      contentFailed={contentFailed}
      todayCounts={todayCounts}
      popularity={popularity}
      initialCategory={typeof category === "string" && getCatalogue().some((p) => p.category === category) ? category : undefined}
      noGstinParam={nogstin === "1" || nogstin === "0" ? nogstin : undefined}
    />
  );
}
