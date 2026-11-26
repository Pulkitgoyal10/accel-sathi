/** Shared by the /products/[id] server page and its client components. No prices live here. */
import type { Product } from "@/domain/catalogue";
import type { Locale } from "@/lib/i18n";

export interface DetailImage {
  src: string;
  alt: string;
  w: number;
  h: number;
  blur?: string;
}

export interface DetailContent {
  headline: string;
  highlights: string[];
  description: string;
  faqs: { q: string; a: string }[];
  specs: { label: string; value: string }[];
  images: DetailImage[];
  reviews: { author: string; rating: number; text: string; synthetic: true }[];
}

/** The committed photos have fixed paths, so the gallery works without the content store. */
export function fallbackImages(product: Pick<Product, "productId" | "productName">): DetailImage[] {
  return [1, 2, 3].map((n) => ({
    src: `/products/${product.productId}/${n}.webp`,
    alt: product.productName,
    w: 1200,
    h: 800,
  }));
}

/** Only these exact IDs are pages. "p04", " P04" and "P4" are all the same plain 404. */
export const PRODUCT_PAGE_ID = /^P\d{2}$/;

export function ratingSummary(reviews: readonly { rating: number }[]) {
  const counts = [5, 4, 3, 2, 1].map((stars) => ({ stars, n: reviews.filter((r) => r.rating === stars).length }));
  const average = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;
  return { total: reviews.length, average, counts };
}

export interface ProductMeta {
  title: string;
  description: string;
}

export function productMeta(productName: string, content: DetailContent | undefined, fallback: string): ProductMeta {
  if (!content) return { title: productName, description: fallback };
  const first = content.highlights.slice(0, 3).join(". ");
  return { title: `${productName}: ${content.headline}`, description: `${content.headline}. ${first}.`.slice(0, 200) };
}

/**
 * schema.org Product. The only price claim is the catalogue's own monthly range. No ratings or
 * reviews: ours are samples, and search engines must not read them as customer reviews.
 */
export function productJsonLd(product: Product, content: DetailContent | undefined, baseUrl: string, locale: Locale) {
  const abs = (path: string) => new URL(path, baseUrl).toString();
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    sku: product.productId,
    name: product.productName,
    category: product.category,
    inLanguage: locale,
    description: content?.description ?? product.description,
    image: (content?.images.length ? content.images : fallbackImages(product)).map((i) => abs(i.src)),
    url: abs(`/products/${product.productId}`),
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "INR",
      lowPrice: product.priceMinInrPerMonth,
      highPrice: product.priceMaxInrPerMonth,
      description: `Demo catalogue price range per month, ${product.unit}.`,
    },
  };
}

/** Safe inside a script element: "<" cannot close the tag. */
export const jsonLdString = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");
