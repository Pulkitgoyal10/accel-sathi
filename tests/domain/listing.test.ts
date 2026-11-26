import { describe, it, expect } from "vitest";
import catalogueJson from "../../src/server/data/catalogue.json";
import { getProductMidPrice, parseCatalogue, type Product } from "@/domain/catalogue";
import { evaluate, type BusinessProfile } from "@/domain/eligibility";
import { rankAlternatives } from "@/domain/ranking";
import { addPick, filterListing, MAX_PICKS, NO_FILTERS, PRICE_BANDS, sortListing } from "@/domain/listing";

const catalogue = parseCatalogue(catalogueJson);
const ids = (ps: Product[]) => ps.map((p) => p.productId);
const noGstin = { cityTier: 1, employeeCount: 500, numSites: 50, hasGstin: false, gstinStatus: null } as BusinessProfile;
/** Independent oracle: ask the rules engine, product by product. */
const passesRGstin = (p: Product) => evaluate(p, noGstin).reasons.find((r) => r.ruleId === "R_GSTIN")!.passed;

describe("listing filters come from the rules, not from product lists", () => {
  it("'No GSTIN needed' shows exactly what R_GSTIN passes", () => {
    const shown = filterListing(catalogue, { ...NO_FILTERS, noGstinOnly: true });
    expect(ids(shown)).toEqual(ids(catalogue.filter(passesRGstin)));
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.length).toBeLessThan(catalogue.length);
  });

  it("follows the catalogue field when it changes (no ID is hard-coded)", () => {
    const flipped = catalogue.map((p) => ({ ...p, requiresGstin: !p.requiresGstin }));
    const shown = filterListing(flipped, { ...NO_FILTERS, noGstinOnly: true });
    expect(ids(shown)).toEqual(ids(catalogue.filter((p) => !passesRGstin(p))));
  });

  it("'Fits my business' keeps products that target the segment", () => {
    const shown = filterListing(catalogue, { ...NO_FILTERS, fitSegment: "prof" });
    expect(ids(shown)).toEqual(ids(catalogue.filter((p) => p.targetSegments.includes("prof"))));
  });

  it("with a saved profile, also drops what the eligibility rules exclude", () => {
    const solo: BusinessProfile = { cityTier: 2, employeeCount: 1, numSites: 1, hasGstin: false, gstinStatus: null, segment: "prof" };
    const shown = filterListing(catalogue, { ...NO_FILTERS, fitSegment: "prof" }, solo);
    const expected = catalogue.filter((p) => p.targetSegments.includes("prof") && evaluate(p, solo).eligible);
    expect(ids(shown)).toEqual(ids(expected));
    expect(shown.length).toBeLessThan(filterListing(catalogue, { ...NO_FILTERS, fitSegment: "prof" }).length);
    // a profile for another segment is not applied to this choice
    const other = filterListing(catalogue, { ...NO_FILTERS, fitSegment: "mfg" }, solo);
    expect(ids(other)).toEqual(ids(catalogue.filter((p) => p.targetSegments.includes("mfg"))));
  });

  it("filters by category, install time and price band, together", () => {
    const shown = filterListing(catalogue, {
      ...NO_FILTERS,
      category: "Connectivity",
      maxInstallDays: 5,
      priceBand: "500to2000",
    });
    expect(shown.length).toBeGreaterThan(0);
    for (const p of shown) {
      expect(p.category).toBe("Connectivity");
      expect(p.typicalInstallDays).toBeLessThanOrEqual(5);
      expect(getProductMidPrice(p)).toBeGreaterThanOrEqual(500);
      expect(getProductMidPrice(p)).toBeLessThan(2000);
    }
  });

  it("the price bands cover every product exactly once", () => {
    const all = (Object.keys(PRICE_BANDS) as (keyof typeof PRICE_BANDS)[]).flatMap((priceBand) =>
      ids(filterListing(catalogue, { ...NO_FILTERS, priceBand }))
    );
    expect(all.sort()).toEqual(ids(catalogue).sort());
  });
});

describe("listing sorts", () => {
  const popularity = { P22: 40, P07: 5 };

  it("'Best fit' is exactly the TOPSIS order", () => {
    const set = filterListing(catalogue, { ...NO_FILTERS, noGstinOnly: true });
    // inputs written out here, so the test does not reuse the code under test
    const topsis = rankAlternatives(
      set.map((p) => ({
        productId: p.productId,
        price: Math.round((p.priceMinInrPerMonth + p.priceMaxInrPerMonth) / 2),
        segmentFit: p.targetSegments.includes("prof") ? 1 : 0,
        installSpeed: p.typicalInstallDays,
        popularity: (popularity as Record<string, number>)[p.productId] ?? 0,
      }))
    ).map((r) => r.productId);
    expect(ids(sortListing(set, "fit", { segment: "prof", segmentPopularity: popularity }))).toEqual(topsis);
  });

  it("choosing a business type re-sorts 'Best fit'", () => {
    const set = filterListing(catalogue, { ...NO_FILTERS, noGstinOnly: true });
    expect(ids(sortListing(set, "fit", { segment: "prof" }))).not.toEqual(ids(sortListing(set, "fit", { segment: "mfg" })));
  });

  it("sorts by price and by install time", () => {
    const prices = sortListing(catalogue, "price").map(getProductMidPrice);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    const days = sortListing(catalogue, "install").map((p) => p.typicalInstallDays);
    expect(days).toEqual([...days].sort((a, b) => a - b));
  });

  it("'Popular today' uses today's counts, then product number", () => {
    const sorted = ids(sortListing(catalogue, "popular", { todayCounts: { P09: 2, P23: 7 } }));
    expect(sorted.slice(0, 3)).toEqual(["P23", "P09", "P01"]);
    expect(ids(sortListing(catalogue, "popular"))).toEqual([...ids(catalogue)].sort());
  });

  it("never mutates the input", () => {
    const before = ids(catalogue);
    sortListing(catalogue, "price");
    expect(ids(catalogue)).toEqual(before);
  });
});

describe("bundle picks", () => {
  const sameSlot = catalogue.filter((p) => p.slot === "broadband");
  const onePerSlot = [...new Map(catalogue.map((p) => [p.slot, p.productId])).values()];

  it("a substitute replaces the earlier pick", () => {
    expect(addPick([sameSlot[0].productId], sameSlot[1].productId, catalogue)).toEqual([sameSlot[1].productId]);
  });

  it("stops at the limit, but still lets a substitute in", () => {
    let picks: string[] = [];
    for (const id of onePerSlot) picks = addPick(picks, id, catalogue);
    expect(picks).toHaveLength(MAX_PICKS);
    expect(addPick(picks, sameSlot[1].productId, catalogue)).toContain(sameSlot[1].productId);
  });

  it("ignores unknown and repeated IDs", () => {
    expect(addPick(["P01"], "P99", catalogue)).toEqual(["P01"]);
    expect(addPick(["P01"], "P01", catalogue)).toEqual(["P01"]);
  });
});
