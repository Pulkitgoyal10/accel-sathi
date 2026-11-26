import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import type { Locale } from "@/lib/i18n";
import type { DetailContent } from "@/lib/productDetail";
import { withTimeout } from "./demandSignal";
import { logSafe } from "./logSafe";
import { DETAIL_TTL_SECONDS, loadProductDetailContent } from "./productDetail";
import { productTag } from "./revalidate";

const CONTENT_TIMEOUT_MS = 8000;

/**
 * Page-side cache for one product's content (detail and compare pages): revalidated every 300 s
 * and by tag (revalidateProduct). A failed load throws inside, so it is never cached; the caller
 * gets null and shows catalogue facts only.
 */
export const getDetailContent = cache(async (id: string): Promise<Record<Locale, DetailContent> | null> => {
  const load = unstable_cache(() => loadProductDetailContent(id), ["product-detail-v1", id], {
    revalidate: DETAIL_TTL_SECONDS,
    tags: [productTag(id)],
  });
  try {
    return await withTimeout(load(), CONTENT_TIMEOUT_MS);
  } catch (err) {
    logSafe.warn("products: detail content load failed", { productId: id, reason: err instanceof Error ? err.name : "unknown" });
    return null;
  }
});
