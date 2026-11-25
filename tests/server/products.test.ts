// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from "vitest";
import { getProductView, productViewSchema, CONTENT_TTL_SECONDS, type StoredContent, type ContentLoader } from "../../src/server/products";
import { _resetCacheForTests, getCacheStats } from "../../src/server/cache";
import { _setRedisForTests } from "../../src/server/redis";
import { recordOrder, _resetDemandMemory } from "../../src/server/demandSignal";
import { buildProductContent } from "../../scripts/seed/product-content";
import { makeConfig } from "../../scripts/seed/config";
import { TEST_PII_KEY } from "../helpers/pg";

const cfg = makeConfig({ scale: 0.05, piiKey: TEST_PII_KEY, docAnchor: new Date("2026-07-15T00:00:00Z") });
/** The real seeded documents, converted the way Mongo + loadContentFromMongo would return them. */
const docs = new Map<string, StoredContent>(
  buildProductContent(cfg).map((d) => [d.productId, JSON.parse(JSON.stringify(d)) as StoredContent])
);

function makeLoader(): ContentLoader & ReturnType<typeof vi.fn> {
  return vi.fn(async (id: string) => docs.get(id) ?? null) as never;
}

beforeEach(() => {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  _setRedisForTests(null); // no Redis: the cache uses its in-memory store
  _resetCacheForTests();
  _resetDemandMemory();
});

describe("getProductView", () => {
  it("merges catalogue facts with localized content", async () => {
    const load = makeLoader();
    const en = await getProductView("P02", "en", { loadContent: load });
    const hi = await getProductView("P02", "hi", { loadContent: load });
    expect(en).not.toBeNull();
    expect(productViewSchema.safeParse(en).success).toBe(true);
    // from the catalogue (code)
    expect(en!.name).toBe("Biz Fibre 300");
    expect(en!.category).toBe("Connectivity");
    expect(en!.catalogue.typicalInstallDays).toBe(5);
    expect(en!.catalogue.minContractMonths).toBe(12);
    expect(en!.catalogue.requiresGstin).toBe(false);
    expect(en!.catalogue.priceMinInrPerMonth).toBeGreaterThan(0);
    // from content (Mongo), per locale
    expect(en!.content!.headline).toMatch(/internet/i);
    expect(hi!.content!.headline).toMatch(/[ऀ-ॿ]/);
    expect(en!.content!.highlights.length).toBeGreaterThanOrEqual(4);
    expect(en!.content!.faqs).toHaveLength(5);
    expect(en!.content!.reviews).toHaveLength(6);
    expect(en!.content!.reviews.every((r) => r.synthetic === true)).toBe(true);
    expect(en!.content!.specs.find((s) => s.label === "Speed")?.value).toBe("300 Mbps");
    expect(hi!.content!.specs.find((s) => s.label === "स्पीड")?.value).toBe("300 Mbps");
    expect(en!.content!.badges).toContain("no_gstin_needed");
    expect(en!.content!.source).toBe("seed");
    // no profile, no segment: no eligibility, no popularity
    expect(en!.eligibility).toBeNull();
    expect(en!.popularity).toBeNull();
  });

  it("returns null for an unknown product and never calls the loader", async () => {
    const load = makeLoader();
    expect(await getProductView("P99", "en", { loadContent: load })).toBeNull();
    expect(await getProductView("../etc", "en", { loadContent: load })).toBeNull();
    expect(load).not.toHaveBeenCalled();
  });

  it("serves from the cache on the second call (one load, tag product:<id>, TTL 600)", async () => {
    expect(CONTENT_TTL_SECONDS).toBe(600);
    const load = makeLoader();
    const first = await getProductView("P05", "en", { loadContent: load });
    const second = await getProductView("P05", "en", { loadContent: load });
    const other = await getProductView("P05", "pa", { loadContent: load }); // another locale reuses the same cached document
    expect(load).toHaveBeenCalledTimes(1);
    expect(second).toEqual(first);
    expect(other!.content!.headline).not.toBe(first!.content!.headline);
    expect(getCacheStats().hits).toBeGreaterThanOrEqual(2);
    await getProductView("P06", "en", { loadContent: load }); // a different product loads separately
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("invalidating tag product:<id> forces a reload", async () => {
    const { invalidate } = await import("../../src/server/cache");
    const load = makeLoader();
    await getProductView("P07", "en", { loadContent: load });
    expect(await invalidate("product:P07")).toBeGreaterThan(0);
    await getProductView("P07", "en", { loadContent: load });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("adds eligibility from the rules when a profile is given (GSTIN-required product, no GSTIN)", async () => {
    const load = makeLoader();
    const noGstin = { cityTier: 1, employeeCount: 12, numSites: 1, hasGstin: false, gstinStatus: null, segment: "mfg" } as const;
    const p03 = await getProductView("P03", "en", { loadContent: load, profile: noGstin });
    expect(p03!.eligibility!.eligible).toBe(false);
    expect(p03!.eligibility!.reasons.find((r) => r.ruleId === "R_GSTIN")?.passed).toBe(false);
    const p01 = await getProductView("P01", "en", { loadContent: load, profile: noGstin });
    expect(p01!.eligibility!.eligible).toBe(true);
    const withGstin = await getProductView("P03", "en", { loadContent: load, profile: { ...noGstin, hasGstin: true, gstinStatus: "Active" } });
    expect(withGstin!.eligibility!.reasons.find((r) => r.ruleId === "R_GSTIN")?.passed).toBe(true);
  });

  it("adds live popularity for the profile's segment", async () => {
    await recordOrder({ segment: "mfg", productIds: ["P01", "P23"], ts: "2026-11-24T10:00:00.000Z" });
    await recordOrder({ segment: "mfg", productIds: ["P01"], ts: "2026-11-24T10:05:00.000Z" });
    const profile = { cityTier: 1, employeeCount: 12, numSites: 1, hasGstin: true, gstinStatus: "Active", segment: "mfg" } as const;
    const v = await getProductView("P01", "en", { loadContent: makeLoader(), profile });
    expect(v!.popularity).toEqual({ segment: "mfg", orders: 2 });
    const none = await getProductView("P02", "en", { loadContent: makeLoader(), profile });
    expect(none!.popularity).toEqual({ segment: "mfg", orders: 0 });
  });

  it("still returns the catalogue facts when the content store is down or empty", async () => {
    const down = vi.fn(async () => {
      throw new Error("mongo down");
    });
    const a = await getProductView("P10", "en", { loadContent: down });
    expect(a!.name).toBe("Managed SD-WAN");
    expect(a!.content).toBeNull();
    _resetCacheForTests();
    const b = await getProductView("P10", "en", { loadContent: async () => null });
    expect(b!.content).toBeNull();
  });
});
