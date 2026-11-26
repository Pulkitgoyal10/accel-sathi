// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import catalogueJson from "../../src/server/data/catalogue.json";
import { parseCatalogue } from "@/domain/catalogue";
import { CATEGORY_KEYS, UNIT_KEYS, categoryKey } from "@/components/products/labels";
import { translations, type Locale } from "@/lib/i18n";
import { buildSearchIndex, expandTerm, searchProducts, SEARCH_SUGGESTIONS } from "@/lib/productSearch";

const catalogue = parseCatalogue(catalogueJson);
const bySlot = (slot: string) => catalogue.find((p) => p.slot === slot)!.productId;

/** The real committed content, indexed the way the page does it. */
function indexFor(locale: Locale) {
  return buildSearchIndex(
    catalogue.map((p) => {
      const file = JSON.parse(fs.readFileSync(path.join("scripts", "content", "products", `${p.productId}.json`), "utf8"));
      return {
        productId: p.productId,
        name: p.productName,
        highlights: file.locale[locale].highlights as string[],
        category: translations[locale][categoryKey(p.category)],
      };
    })
  );
}
const index = { en: indexFor("en"), hi: indexFor("hi"), pa: indexFor("pa") };

describe("product search", () => {
  it.each([
    ["en", "camera"],
    ["hi", "camera"],
    ["hi", "कैमरा"],
    ["en", "कैमरा"],
    ["pa", "camera"],
  ] as const)("finds Cloud CCTV first in %s for %s", (locale, query) => {
    expect(searchProducts(index[locale], query)![0]).toBe(bySlot("cctv"));
  });

  it("finds Wi-Fi and billing through synonyms, with or without the nukta", () => {
    for (const q of ["wifi", "वाई-फाई", "वाई-फ़ाई"]) expect(searchProducts(index.hi, q)).toContain(bySlot("wifi"));
    for (const q of ["bill", "बिल"]) expect(searchProducts(index.hi, q)).toContain(bySlot("pos"));
    expect(expandTerm("WiFi")).toContain("वाई-फाई");
  });

  it("every suggestion shown on the empty state finds something in its language", () => {
    for (const locale of ["en", "hi", "pa"] as const) {
      for (const s of SEARCH_SUGGESTIONS[locale]) expect(searchProducts(index[locale], s)!.length, `${locale} ${s}`).toBeGreaterThan(0);
    }
  });

  it("needs every word to match, and returns nothing for nonsense", () => {
    const one = searchProducts(index.en, "cloud")!;
    const two = searchProducts(index.en, "cloud camera")!;
    expect(two.length).toBeLessThan(one.length);
    expect(two).toContain(bySlot("cctv"));
    expect(searchProducts(index.en, "zzqxv")).toEqual([]);
  });

  it("an empty query means no search", () => {
    expect(searchProducts(index.en, "   ")).toBeNull();
  });

  it("every catalogue category and unit has a translation in 3 languages", () => {
    for (const p of catalogue) {
      for (const key of [CATEGORY_KEYS[p.category], UNIT_KEYS[p.unit]]) {
        expect(key, `${p.category} / ${p.unit}`).toBeDefined();
        for (const locale of ["en", "hi", "pa"] as const) expect(translations[locale][key]).toBeTruthy();
      }
    }
  });
});
