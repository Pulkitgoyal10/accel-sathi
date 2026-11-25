import "server-only";
import { z } from "zod";
import type { Product } from "@/domain/catalogue";
import { evaluate, type BusinessProfile } from "@/domain/eligibility";
import { cached } from "./cache";
import { getProductById } from "./data";
import { getPopularity, isDemandSegment } from "./demandSignal";
import { logSafe } from "./logSafe";
import { collectionsFor } from "./mongo/collections";
import { getDb } from "./mongo/client";

/**
 * getProductView(id, locale) = catalogue (code) + content (Mongo, cached) + live popularity (Redis)
 * + eligibility for an optional profile (src/domain).
 * Prices are NOT part of the content: `price` comes from the catalogue fields only. Content text
 * never carries a price (tests enforce it). The AI never touches this.
 */

export const LOCALES = ["en", "hi", "pa"] as const;
export type Locale = (typeof LOCALES)[number];
export const CONTENT_TTL_SECONDS = 600;

const localizedString = z.object({ en: z.string(), hi: z.string(), pa: z.string() });

/** What we keep in the cache: plain JSON (dates as ISO strings). */
const storedContentSchema = z.object({
  productId: z.string(),
  locale: z.object({ en: z.unknown(), hi: z.unknown(), pa: z.unknown() }),
  specs: z.record(z.string(), z.unknown()),
  images: z.array(z.object({ src: z.string(), alt: z.string(), w: z.number(), h: z.number(), blur: z.string().optional() })),
  model3d: z.object({ kind: z.string(), params: z.record(z.string(), z.unknown()) }).optional(),
  badges: z.array(z.string()),
  reviews: z.array(z.object({ author: z.string(), rating: z.number(), text: localizedString, synthetic: z.literal(true) })),
  updatedAt: z.string(),
  source: z.enum(["seed", "live"]),
});
export type StoredContent = z.infer<typeof storedContentSchema>;

const localeContentSchema = z.object({
  headline: z.string(),
  highlights: z.array(z.string()),
  description: z.string(),
  faqs: z.array(z.object({ q: z.string(), a: z.string() })),
});

const specRowSchema = z.object({ label: localizedString, value: localizedString });

export const productViewSchema = z.object({
  productId: z.string(),
  locale: z.enum(LOCALES),
  name: z.string(),
  category: z.string(),
  unit: z.string(),
  catalogue: z.object({
    priceMinInrPerMonth: z.number(),
    priceMaxInrPerMonth: z.number(),
    oneTimeSetupInr: z.number(),
    minContractMonths: z.number(),
    typicalInstallDays: z.number(),
    requiresGstin: z.boolean(),
    targetSegments: z.array(z.string()),
    slot: z.string(),
  }),
  content: z
    .object({
      headline: z.string(),
      highlights: z.array(z.string()),
      description: z.string(),
      faqs: z.array(z.object({ q: z.string(), a: z.string() })),
      specs: z.array(z.object({ label: z.string(), value: z.string() })),
      images: z.array(z.object({ src: z.string(), alt: z.string(), w: z.number(), h: z.number(), blur: z.string().optional() })),
      model3d: z.object({ kind: z.string(), params: z.record(z.string(), z.unknown()) }).optional(),
      badges: z.array(z.string()),
      reviews: z.array(z.object({ author: z.string(), rating: z.number(), text: z.string(), synthetic: z.literal(true) })),
      source: z.enum(["seed", "live"]),
    })
    .nullable(), // null when no content document exists (the page then shows catalogue facts only)
  popularity: z.object({ segment: z.string(), orders: z.number() }).nullable(),
  eligibility: z
    .object({
      eligible: z.boolean(),
      fitScore: z.number(),
      reasons: z.array(z.object({ ruleId: z.string(), passed: z.boolean(), message: z.string() })),
    })
    .nullable(),
});
export type ProductView = z.infer<typeof productViewSchema>;

export type ContentLoader = (productId: string) => Promise<StoredContent | null>;

/** Default loader: one product_content document from Mongo, as plain JSON. */
export const loadContentFromMongo: ContentLoader = async (productId) => {
  const db = await getDb();
  const doc = await collectionsFor(db).productContent.findOne({ productId });
  if (!doc) return null;
  const { _id: _ignored, ...rest } = doc as typeof doc & { _id?: unknown };
  void _ignored;
  return storedContentSchema.parse({ ...rest, updatedAt: rest.updatedAt.toISOString() });
};

export interface ProductViewOptions {
  /** Optional business profile: adds the eligibility block (rules run in src/domain). */
  profile?: BusinessProfile;
  /** Test hook. */
  loadContent?: ContentLoader;
}

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

function buildContent(stored: StoredContent, locale: Locale): NonNullable<ProductView["content"]> {
  const loc = localeContentSchema.parse(stored.locale[locale]);
  const rows = z.array(specRowSchema).safeParse((stored.specs as { rows?: unknown }).rows);
  return {
    ...loc,
    specs: rows.success ? rows.data.map((r) => ({ label: r.label[locale], value: r.value[locale] })) : [],
    images: stored.images,
    model3d: stored.model3d,
    badges: stored.badges,
    reviews: stored.reviews.map((r) => ({ author: r.author, rating: r.rating, text: r.text[locale], synthetic: r.synthetic })),
    source: stored.source,
  };
}

/** Returns null for an unknown product ID. Never throws for missing content or a failing popularity read. */
export async function getProductView(productId: string, locale: Locale, opts: ProductViewOptions = {}): Promise<ProductView | null> {
  const product: Product | null = getProductById(productId);
  if (!product) return null;
  const loader = opts.loadContent ?? loadContentFromMongo;

  let stored: StoredContent | null = null;
  try {
    stored = await cached(`product:${product.productId}:content`, CONTENT_TTL_SECONDS, () => loader(product.productId), { tags: [`product:${product.productId}`] });
  } catch (err) {
    logSafe.warn("products: content load failed", { productId: product.productId, reason: err instanceof Error ? err.message : "unknown" });
  }

  const segment = opts.profile?.segment;
  let popularity: ProductView["popularity"] = null;
  if (isDemandSegment(segment)) {
    const pop = await getPopularity(segment);
    popularity = { segment, orders: pop[product.productId] ?? 0 };
  }

  const result = opts.profile ? evaluate(product, opts.profile) : null;

  return productViewSchema.parse({
    productId: product.productId,
    locale,
    name: product.productName,
    category: product.category,
    unit: product.unit,
    catalogue: {
      priceMinInrPerMonth: product.priceMinInrPerMonth,
      priceMaxInrPerMonth: product.priceMaxInrPerMonth,
      oneTimeSetupInr: product.oneTimeSetupInr,
      minContractMonths: product.minContractMonths,
      typicalInstallDays: product.typicalInstallDays,
      requiresGstin: product.requiresGstin,
      targetSegments: product.targetSegments,
      slot: product.slot,
    },
    content: stored ? buildContent(stored, locale) : null,
    popularity,
    eligibility: result
      ? { eligible: result.eligible, fitScore: result.fitScore, reasons: result.reasons.map((r) => ({ ruleId: r.ruleId, passed: r.passed, message: r.message })) }
      : null,
  });
}
