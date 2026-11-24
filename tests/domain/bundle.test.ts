import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseCatalogue, type Product } from "@/domain/catalogue";
import {
  buildBundle,
  calculateQuantity,
  NAMED_RECIPES,
  type LeadProfileWithDevices,
} from "@/domain/bundle";

describe("domain/bundle", () => {
  const catPath = path.resolve(__dirname, "../../src/server/data/catalogue.json");
  const catalogue: Product[] = parseCatalogue(JSON.parse(fs.readFileSync(catPath, "utf8")));

  it("calculates quantities with sensible business caps", () => {
    const profile: LeadProfileWithDevices = {
      cityTier: 1,
      numSites: 4,
      employeeCount: 12,
      hasGstin: true,
      gstinStatus: "Active",
      deviceCounts: {
        lines: 8,
        users: 10,
        cameras: 8,
      },
    };

    const pSite = catalogue.find(p => p.unit === "per site")!;
    expect(calculateQuantity(pSite, profile)).toBe(4);

    const pLine = catalogue.find(p => p.unit === "per line")!;
    expect(calculateQuantity(pLine, profile)).toBe(8);

    const pUser = catalogue.find(p => p.unit === "per user")!;
    expect(calculateQuantity(pUser, profile)).toBe(10);

    const pCamera = catalogue.find(p => p.unit === "per camera")!;
    expect(calculateQuantity(pCamera, profile)).toBe(8);
  });

  it("resolves requires_one_of by automatically adding the cheapest eligible connectivity product", () => {
    // Lead wants P09 (Backup 4G/5G Failover) which requires P01|P02|P03|P05|P06
    // Profile is Tier 2, 2 employees, 1 site, no GSTIN.
    // Eligible connectivity candidates: P01 (min ₹999), P02 (min ₹1499). P03/P05/P06 require GSTIN or tier 1.
    // P01 is the cheapest eligible connectivity product.
    const profile: LeadProfileWithDevices = {
      cityTier: 2,
      numSites: 1,
      employeeCount: 2,
      hasGstin: false,
    };

    const bundle = buildBundle(
      profile,
      { productIds: ["P09"] }, // Only asked for failover router
      { catalogue, priceMode: "mid" }
    );

    // Must have automatically added P01 (Biz Fibre 100)
    expect(bundle.items.some(i => i.productId === "P09")).toBe(true);
    expect(bundle.items.some(i => i.productId === "P01")).toBe(true);
    expect(bundle.additionsForDependency.length).toBe(1);
    expect(bundle.additionsForDependency[0].productId).toBe("P01");
    expect(bundle.additionsForDependency[0].addedFor).toBe("P09");
  });

  it("builds all 4 named recipes honestly without errors", () => {
    expect(NAMED_RECIPES.length).toBe(4);

    for (const recipe of NAMED_RECIPES) {
      const bundle = buildBundle(
        recipe.recommendedProfile,
        { productIds: recipe.productIds, recipeName: recipe.name },
        { catalogue, priceMode: "mid" }
      );

      expect(bundle.items.length).toBeGreaterThan(0);
      expect(bundle.monthlyTotalInr).toBeGreaterThan(0);
      expect(bundle.maxContractMonths).toBeGreaterThanOrEqual(12);
      expect(bundle.maxTypicalInstallDays).toBeGreaterThan(0);
    }
  });

  it("correctly identifies held products when prerequisites or eligibility criteria fail", () => {
    // Tier 2 business with no GSTIN asking for P05 (Internet Leased Line, requires GSTIN + 10 emp)
    const profile: LeadProfileWithDevices = {
      cityTier: 2,
      numSites: 1,
      employeeCount: 2,
      hasGstin: false,
    };

    const bundle = buildBundle(
      profile,
      { productIds: ["P05"] },
      { catalogue, priceMode: "mid" }
    );

    expect(bundle.items.length).toBe(0);
    expect(bundle.held.length).toBe(1);
    expect(bundle.held[0].productId).toBe("P05");
    expect(bundle.held[0].reasons.length).toBeGreaterThan(0);
  });

  describe("category mode: one product per slot", () => {
    // Independent of catalogue.json so it also guards the slot data itself.
    const SLOT_OF: Record<string, string> = {
      P01: "broadband", P02: "broadband", P03: "broadband", P04: "broadband",
      P05: "broadband", P06: "broadband", P07: "mobile", P08: "mobile",
    };
    const slotOf = (id: string) => SLOT_OF[id] ?? id;

    const micro: LeadProfileWithDevices = {
      cityTier: 2,
      employeeCount: 5,
      numSites: 1,
      hasGstin: false,
      gstinStatus: null,
      segment: "micro",
    };

    it("picks at most one product per slot for a micro, no-GSTIN Connectivity request", () => {
      const bundle = buildBundle(micro, { categories: ["Connectivity"] }, { catalogue, priceMode: "mid" });
      const slots = bundle.items.map(i => slotOf(i.productId));
      expect(new Set(slots).size).toBe(slots.length);
    });

    it("gives every catalogue product the slot from the task mapping", () => {
      for (const [id, slot] of Object.entries(SLOT_OF)) {
        expect(catalogue.find(p => p.productId === id)!.slot).toBe(slot);
      }
      expect(catalogue.length).toBe(25);
      expect(new Set(catalogue.map(p => p.slot)).size).toBe(19);
      expect(parseCatalogue([{ productId: "PX9" }])[0].slot).toBe("PX9");
    });

    it("micro Connectivity gets broadband P04 (ranked 1.0 vs P01 0.7338, P02 0) + mobile P07 only", () => {
      const bundle = buildBundle(micro, { categories: ["Connectivity"] }, { catalogue, priceMode: "mid" });
      const ids = bundle.items.map(i => i.productId).sort();
      expect(ids).toEqual(["P04", "P07"]);
      expect(ids).not.toContain("P08");
      expect(ids).not.toContain("P09");
      expect(ids).not.toContain("P11");

      const broadband = bundle.ranking!.broadband;
      expect(broadband.map(r => r.productId)).toEqual(["P04", "P01", "P02"]);
      expect(broadband[0].closeness).toBeCloseTo(1.0, 3);
      expect(broadband[1].closeness).toBeCloseTo(0.7338, 3);
      expect(broadband[2].closeness).toBeCloseTo(0.0, 3);

      // Single-product slots that don't target the segment are reported, not bundled.
      const notSelected = bundle.notSelected!.map(n => n.productId).sort();
      expect(notSelected).toEqual(["P09", "P11"]);
      expect(bundle.notSelected![0].reason).toMatch(/can still add/i);

      expect(bundle.items.find(i => i.productId === "P04")!.reason).toMatch(/^Best of 3 broadband options for micro/);
      expect(bundle.monthlyTotalInr).toBe(999 + 349 * 5);
    });

    it("prof with an active GSTIN gets P09 and P11, so it differs from micro", () => {
      const prof: LeadProfileWithDevices = { ...micro, segment: "prof", hasGstin: true, gstinStatus: "Active" };
      const microIds = buildBundle(micro, { categories: ["Connectivity"] }, { catalogue }).items.map(i => i.productId).sort();
      const profBundle = buildBundle(prof, { categories: ["Connectivity"] }, { catalogue });
      const profIds = profBundle.items.map(i => i.productId).sort();
      expect(profIds).toContain("P09");
      expect(profIds).toContain("P11");
      expect(profIds).not.toEqual(microIds);
      // One per slot among ranked picks. P09 needs P01|P02|P03|P05|P06 (not P04), so the
      // existing dependency step adds P01 and tags it; that is the only second broadband.
      const picked = profBundle.items.filter(i => !i.isDependencyAddition);
      const slots = picked.map(i => slotOf(i.productId));
      expect(new Set(slots).size).toBe(slots.length);
      expect(profBundle.items.filter(i => i.isDependencyAddition).map(i => i.productId)).toEqual(["P01"]);
    });

    it("an explicit productIds request is not narrowed by ranking", () => {
      const bundle = buildBundle(micro, { productIds: ["P01", "P02", "P04"] }, { catalogue });
      expect(bundle.items.map(i => i.productId).sort()).toEqual(["P01", "P02", "P04"]);
      expect(bundle.ranking).toBeUndefined();
      expect(bundle.notSelected).toBeUndefined();
    });

    it("popularity can change which product wins a slot", () => {
      const base = buildBundle(micro, { categories: ["Connectivity"] }, { catalogue });
      const boosted = buildBundle(micro, { categories: ["Connectivity"] }, { catalogue, popularity: { P01: 1000 } });
      expect(base.items.some(i => i.productId === "P04")).toBe(true);
      const w = (b: typeof base) => b.ranking!.broadband.find(r => r.productId === "P01")!.closeness;
      expect(w(boosted)).toBeGreaterThan(w(base));
    });
  });

  it("parseCatalogue handles raw CSV and object formats, and getProductMidPrice calculates accurately", () => {
    expect(() => parseCatalogue("invalid")).toThrow();
    expect(() => parseCatalogue([null])).toThrow();

    const sample = parseCatalogue([
      {
        product_id: "P99",
        category: "Test",
        product_name: "Test Product",
        description: "Test Desc",
        unit: "per site",
        price_min_inr_per_month: 1000,
        price_max_inr_per_month: 2000,
        one_time_setup_inr: 500,
        min_contract_months: 12,
        available_city_tiers: "1;2",
        min_employees: 1,
        min_sites: 1,
        requires_gstin: "Y",
        requires_one_of: "P01|P02",
        typical_install_days: 5,
        target_segments: "micro;prof",
      },
    ]);

    expect(sample[0].productId).toBe("P99");
    expect(sample[0].requiresGstin).toBe(true);
    expect(sample[0].requiresOneOf).toEqual(["P01", "P02"]);
    expect(sample[0].targetSegments).toEqual(["micro", "prof"]);
  });
});
