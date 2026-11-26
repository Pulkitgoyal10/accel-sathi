import "server-only";
import type { Locale } from "@/lib/i18n";
import type { DetailContent } from "@/lib/productDetail";
import { getProductView, loadContentFromMongo, LOCALES, type ContentLoader } from "./products";

export const DETAIL_TTL_SECONDS = 300;

/** One retry: dropped connections happen, and getDb() opens a fresh one after a failure. */
const loadWithRetry: ContentLoader = (id) => loadContentFromMongo(id).catch(() => loadContentFromMongo(id));

/**
 * The product's text, photos and sample reviews in all three languages (the language switch is
 * client-side), through getProductView and its tagged cache. Throws when there is no content, so
 * a failure is never cached by the caller. Prices never come from here.
 */
export async function loadProductDetailContent(
  productId: string,
  loadContent: ContentLoader = loadWithRetry
): Promise<Record<Locale, DetailContent>> {
  const views = await Promise.all(LOCALES.map((l) => getProductView(productId, l, { loadContent })));
  const [en, hi, pa] = views.map((view): DetailContent => {
    if (!view?.content) throw new Error("product content unavailable");
    const { headline, highlights, description, faqs, specs, images, reviews } = view.content;
    return { headline, highlights, description, faqs, specs, images, reviews };
  });
  return { en, hi, pa };
}
