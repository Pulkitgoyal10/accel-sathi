// @vitest-environment node
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import catalogueJson from "../../src/server/data/catalogue.json";
import { parseCatalogue } from "../../src/domain/catalogue";

const catalogue = parseCatalogue(catalogueJson);
const DIR = path.join(process.cwd(), "scripts", "content", "products");
const LOCALES = ["en", "hi", "pa"] as const;
type Loc = { headline: string; highlights: string[]; description: string; faqs: { q: string; a: string }[] };
interface ProductFile {
  productId: string;
  model3d: { kind: string };
  imageQueries: string[];
  locale: Record<(typeof LOCALES)[number], Loc>;
  specs: { label: Record<string, string>; value: Record<string, string> }[];
  reviews: { author: string; rating: number; text: Record<string, string> }[];
}
const read = (id: string): ProductFile => JSON.parse(fs.readFileSync(path.join(DIR, `${id}.json`), "utf8"));
const words = (s: string) => s.trim().split(/\s+/).length;
const allText = (f: ProductFile) =>
  JSON.stringify([f.locale, f.specs, f.reviews.map((r) => r.text)]);

// Any currency marker, or a "<number> per month" pattern, counts as a price.
const PRICE = /₹|\bRs\.?\s*\d|\bINR\b|रुपय|रु\.|ਰੁਪਏ|\$\s*\d|\d\s*(?:\/|per\s+)(?:month|mo)\b|प्रति माह|ਪ੍ਰਤੀ ਮਹੀਨਾ/i;

describe("product content files (source of truth in git)", () => {
  it("has exactly one file per catalogue product", () => {
    const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".json")).map((f) => f.replace(".json", "")).sort();
    expect(files).toEqual(catalogue.map((p) => p.productId).sort());
    expect(files).toHaveLength(25);
  });

  for (const p of catalogue) {
    describe(`${p.productId} ${p.productName}`, () => {
      const f = read(p.productId);

      it("has complete content in en, hi and pa", () => {
        expect(f.productId).toBe(p.productId);
        for (const l of LOCALES) {
          const c = f.locale[l];
          expect(c.headline.length).toBeGreaterThan(5);
          expect(c.highlights.length).toBeGreaterThanOrEqual(4);
          expect(c.highlights.length).toBeLessThanOrEqual(6);
          expect(words(c.description)).toBeGreaterThanOrEqual(120);
          expect(words(c.description)).toBeLessThanOrEqual(180);
          expect(c.faqs).toHaveLength(5);
          for (const q of c.faqs) {
            expect(q.q.length).toBeGreaterThan(3);
            expect(q.a.length).toBeGreaterThan(3);
          }
        }
      });

      it("Hindi is Devanagari and Punjabi is Gurmukhi (not left in English)", () => {
        expect(f.locale.hi.description).toMatch(/[ऀ-ॿ]/);
        expect(f.locale.hi.headline).toMatch(/[ऀ-ॿ]/);
        expect(f.locale.pa.description).toMatch(/[਀-੿]/);
        expect(f.locale.pa.headline).toMatch(/[਀-੿]/);
        expect(f.locale.hi.description).not.toBe(f.locale.en.description);
        expect(f.locale.pa.description).not.toBe(f.locale.en.description);
      });

      it("writes NO price anywhere in the content (prices come from the catalogue at runtime)", () => {
        expect(allText(f)).not.toMatch(PRICE);
        // and none of this product's catalogue price figures appear as a stand-alone amount
        for (const amount of [p.priceMinInrPerMonth, p.priceMaxInrPerMonth, p.oneTimeSetupInr].filter((n) => n >= 100)) {
          const grouped = new Intl.NumberFormat("en-IN").format(amount);
          const re = new RegExp(`(?<![\d,.])(?:${amount}|${grouped.replace(/,/g, ",")})(?![\d,]*\s*(?:Mbps|Gbps|GB|TB|SMS|conversations|days|months))`);
          // the product NAME may contain a plan number ("Business Postpaid 299"); that is a label, not a price claim
          for (const l of LOCALES) expect(f.locale[l].description.split(p.productName).join("")).not.toMatch(re);
        }
      });

      it("matches the catalogue facts (install days, contract months, GSTIN, speeds)", () => {
        const spec = (label: string) => f.specs.find((s) => s.label.en === label)?.value.en;
        expect(spec("Typical install time")).toBe(`${p.typicalInstallDays} ${p.typicalInstallDays === 1 ? "day" : "days"}`);
        expect(spec("Minimum contract")).toBe(`${p.minContractMonths} ${p.minContractMonths === 1 ? "month" : "months"}`);
        expect(spec("GSTIN required")).toBe(p.requiresGstin ? "Yes" : "No");
        expect(f.locale.en.description).toContain(`about ${p.typicalInstallDays} ${p.typicalInstallDays === 1 ? "day" : "days"}`);
        expect(f.locale.en.description).toContain(`${p.minContractMonths} ${p.minContractMonths === 1 ? "month" : "months"}`);
        expect(f.locale.en.description.includes("A GSTIN is required")).toBe(p.requiresGstin);
        expect(f.locale.en.description.includes("No GSTIN is needed")).toBe(!p.requiresGstin);
        // every speed/size/volume figure in the catalogue description is repeated in the content
        const figures = p.description.match(/\d[\d,.]*\s?(?:Mbps|Gbps|GB|TB|SMS|%)/g) ?? [];
        const en = JSON.stringify(f.locale.en) + JSON.stringify(f.specs);
        for (const fig of figures) expect(en.replace(/\s/g, "")).toContain(fig.replace(/\s/g, ""));
        // the segment names are the product's own
        expect(f.specs.find((s) => s.label.en === "Category")?.value.en).toBe(p.category);
      });

      it("never claims to be Airtel", () => {
        expect(allText(f)).not.toMatch(/airtel/i);
      });

      it("has 6 sample reviews with ratings 3 to 5, in 3 languages", () => {
        expect(f.reviews).toHaveLength(6);
        for (const r of f.reviews) {
          expect(r.rating).toBeGreaterThanOrEqual(3);
          expect(r.rating).toBeLessThanOrEqual(5);
          for (const l of LOCALES) expect(r.text[l].length).toBeGreaterThan(5);
          expect(r.author).toMatch(/,/);
        }
      });

      it("has a 3D kind and image queries", () => {
        expect(["router", "ont", "sim", "cctv", "sensor", "phone", "ap", "cloud", "shield", "van"]).toContain(f.model3d.kind);
        expect(f.imageQueries.length).toBeGreaterThanOrEqual(3);
      });
    });
  }

  it("mean sample rating is about 4.2", () => {
    const all = catalogue.flatMap((p) => read(p.productId).reviews.map((r) => r.rating));
    const mean = all.reduce((a, b) => a + b, 0) / all.length;
    expect(all).toHaveLength(150);
    expect(mean).toBeGreaterThan(4.0);
    expect(mean).toBeLessThan(4.5);
  });
});
