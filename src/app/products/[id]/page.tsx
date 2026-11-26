import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ProductDetail } from "@/components/products/ProductDetail";
import type { Product } from "@/domain/catalogue";
import { LOCALES, type Locale } from "@/lib/i18n";
import { jsonLdString, PRODUCT_PAGE_ID, productJsonLd, productMeta, type DetailContent } from "@/lib/productDetail";
import { getCatalogue, getProductById } from "@/server/data";
import { DEMAND_SEGMENTS, getPopularity, getTodayCounts, withTimeout, type DemandSegment } from "@/server/demandSignal";
import { logSafe } from "@/server/logSafe";
import { DETAIL_TTL_SECONDS, loadProductDetailContent } from "@/server/productDetail";
import { productTag } from "@/server/revalidate";

const CONTENT_TIMEOUT_MS = 8000;
const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "https://accel-sathi.vercel.app";

type Params = Promise<{ id: string }>;
type Search = Promise<{ [key: string]: string | string[] | undefined }>;

/** Every kind of unknown ID is refused here, before any database or cache read. */
function findProduct(id: string): Product | null {
  return PRODUCT_PAGE_ID.test(id) ? getProductById(id) : null;
}

const langOf = (value: unknown): Locale | undefined => LOCALES.find((l) => l === value);

/**
 * Data is revalidated every 300 s and by tag (revalidateProduct). The HTML itself renders per
 * request, because the CSP nonce needs that. A failed load throws, so it is never cached.
 */
const getContent = cache(async (id: string): Promise<Record<Locale, DetailContent> | null> => {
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

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: Search }): Promise<Metadata> {
  const product = findProduct((await params).id);
  if (!product) return {};
  const lang = langOf((await searchParams).lang) ?? "en";
  const content = await getContent(product.productId);
  const meta = productMeta(product.productName, content?.[lang], product.description);
  const path = `/products/${product.productId}`;
  const languagePath = (l: Locale) => (l === "en" ? path : `${path}?lang=${l}`);
  return {
    title: meta.title,
    description: meta.description,
    alternates: {
      canonical: languagePath(lang),
      languages: Object.fromEntries(LOCALES.map((l) => [l, languagePath(l)])),
    },
    openGraph: {
      title: meta.title,
      description: meta.description,
      locale: `${lang}_IN`,
      images: [`/products/${product.productId}/1.webp`],
    },
  };
}

export default async function ProductPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const product = findProduct((await params).id);
  if (!product) notFound();

  const lang = langOf((await searchParams).lang);
  const [content, todayCounts, nonce, ...bySegment] = await Promise.all([
    getContent(product.productId),
    getTodayCounts(),
    headers().then((h) => h.get("x-nonce") ?? undefined),
    ...DEMAND_SEGMENTS.map((s) => getPopularity(s)),
  ]);
  const popularity = Object.fromEntries(DEMAND_SEGMENTS.map((s, i) => [s, bySegment[i]])) as Record<
    DemandSegment,
    Record<string, number>
  >;

  return (
    <>
      {/* React writes script text as it is; jsonLdString escapes "<" so it cannot close the tag. */}
      <script type="application/ld+json" nonce={nonce}>
        {jsonLdString(productJsonLd(product, content?.[lang ?? "en"], BASE_URL, lang ?? "en"))}
      </script>
      <ProductDetail
        key={product.productId}
        product={product}
        catalogue={getCatalogue()}
        content={content}
        popularity={popularity}
        ordersToday={todayCounts[product.productId] ?? 0}
        initialLocale={lang}
      />
    </>
  );
}
