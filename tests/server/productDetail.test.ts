// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { _resetCacheForTests } from "@/server/cache";
import { _setRedisForTests } from "@/server/redis";
import { getCatalogue } from "@/server/data";
import { loadProductDetailContent } from "@/server/productDetail";
import type { StoredContent } from "@/server/products";
import { jsonLdString, PRODUCT_PAGE_ID, productJsonLd, productMeta, ratingSummary } from "@/lib/productDetail";
import { makeConfig } from "../../scripts/seed/config";
import { buildProductContent } from "../../scripts/seed/product-content";
import { TEST_PII_KEY } from "../helpers/pg";

const catalogue = getCatalogue();
const cfg = makeConfig({ scale: 0.05, piiKey: TEST_PII_KEY, docAnchor: new Date("2026-07-15T00:00:00Z") });
const docs = new Map(buildProductContent(cfg).map((d) => [d.productId, JSON.parse(JSON.stringify(d)) as StoredContent]));
const loader = async (id: string) => docs.get(id) ?? null;

beforeEach(() => {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  _setRedisForTests(null);
  _resetCacheForTests();
});

describe("product detail content", () => {
  it("loads all three languages from one document read", async () => {
    const spy = vi.fn(loader);
    const content = await loadProductDetailContent("P04", spy);
    expect(spy.mock.calls.length).toBe(1);
    expect(Object.keys(content)).toEqual(["en", "hi", "pa"]);
    for (const c of Object.values(content)) {
      expect(c.images).toHaveLength(3);
      expect(c.faqs).toHaveLength(5);
      expect(c.reviews).toHaveLength(6);
      expect(c.specs.length).toBeGreaterThan(0);
    }
    expect(content.hi.headline).not.toBe(content.en.headline);
  });

  it("throws when there is no content, so the failure is not cached by the page", async () => {
    await expect(loadProductDetailContent("P04", async () => null)).rejects.toThrow();
  });

  it("only exact IDs are product pages", () => {
    for (const ok of ["P01", "P25"]) expect(PRODUCT_PAGE_ID.test(ok)).toBe(true);
    for (const bad of ["p04", "P4", "P004", " P04", "P04 ", "abc", "../P04", "P04;x", ""]) {
      expect(PRODUCT_PAGE_ID.test(bad), JSON.stringify(bad)).toBe(false);
    }
  });
});

describe("structured data and metadata", () => {
  it("claims only the catalogue's price range, and no ratings or reviews", async () => {
    for (const product of catalogue) {
      const content = (await loadProductDetailContent(product.productId, loader)).en;
      const ld = productJsonLd(product, content, "https://example.test", "en");
      expect(ld.offers).toMatchObject({
        "@type": "AggregateOffer",
        priceCurrency: "INR",
        lowPrice: product.priceMinInrPerMonth,
        highPrice: product.priceMaxInrPerMonth,
      });
      const text = JSON.stringify(ld);
      expect(text).not.toMatch(/aggregateRating|ratingValue|"review"|airtel(?!\.)/i);
      expect(ld.image[0]).toBe(`https://example.test/products/${product.productId}/1.webp`);
    }
  });

  it("cannot break out of its script element, and stays valid JSON after React renders it", () => {
    const input = { name: '</script><script>alert("1")</script> & more' };
    const out = jsonLdString(input);
    expect(out).not.toContain("<");
    const html = renderToString(createElement("script", { type: "application/ld+json" }, out));
    expect(html.split("</script")).toHaveLength(2);
    const body = html.slice(html.indexOf(">") + 1, html.lastIndexOf("</script>"));
    expect(JSON.parse(body)).toEqual(input);
  });

  it("has a different title and description per language", async () => {
    const content = await loadProductDetailContent("P23", loader);
    const metas = (["en", "hi", "pa"] as const).map((l) => productMeta("Cloud CCTV", content[l], "fallback"));
    expect(new Set(metas.map((m) => m.title)).size).toBe(3);
    expect(new Set(metas.map((m) => m.description)).size).toBe(3);
    expect(productMeta("Cloud CCTV", undefined, "fallback")).toEqual({ title: "Cloud CCTV", description: "fallback" });
  });

  it("summarises ratings from the sample reviews themselves", () => {
    const s = ratingSummary([{ rating: 5 }, { rating: 4 }, { rating: 4 }, { rating: 3 }]);
    expect(s).toMatchObject({ total: 4, average: 4 });
    expect(s.counts.map((c) => c.n)).toEqual([1, 2, 1, 0, 0]);
  });
});
