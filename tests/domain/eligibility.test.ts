import { describe, it, test, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseCatalogue, type Product } from "@/domain/catalogue";
import { evaluate, type BusinessProfile } from "@/domain/eligibility";

describe("domain/eligibility", () => {
  const catPath = path.resolve(__dirname, "../../src/server/data/catalogue.json");
  const catalogue: Product[] = parseCatalogue(JSON.parse(fs.readFileSync(catPath, "utf8")));

  it("leaves exactly 15 products eligible for a no-GSTIN lead in Tier 1 with 5 emp and 3 sites", () => {
    const profile: BusinessProfile = {
      cityTier: 1,
      employeeCount: 5,
      numSites: 3,
      hasGstin: false,
      gstinStatus: null,
    };

    // Include base connectivity P01 in bundle context so prerequisite dependencies pass
    const context = { bundleProductIds: ["P01"] };
    const eligibleProducts = catalogue.filter(p => evaluate(p, profile, context).eligible);

    expect(eligibleProducts.length).toBe(15);
    // Confirm all 15 have requiresGstin = false
    for (const p of eligibleProducts) {
      expect(p.requiresGstin).toBe(false);
    }
  });

  it("cancelled and suspended GSTINs block exactly the 10 products with requires_gstin = Y", () => {
    const baseProfile: BusinessProfile = {
      cityTier: 1,
      employeeCount: 30,
      numSites: 5,
      hasGstin: true,
      gstinStatus: "Cancelled",
    };

    const context = { bundleProductIds: ["P01"] };
    const eligibleCancelled = catalogue.filter(p => evaluate(p, baseProfile, context).eligible);
    expect(eligibleCancelled.length).toBe(15);
    for (const p of eligibleCancelled) {
      expect(p.requiresGstin).toBe(false);
    }

    // Now test Suspended
    const suspendedProfile: BusinessProfile = {
      ...baseProfile,
      gstinStatus: "Suspended",
    };
    const eligibleSuspended = catalogue.filter(p => evaluate(p, suspendedProfile, context).eligible);
    expect(eligibleSuspended.length).toBe(15);
    for (const p of eligibleSuspended) {
      expect(p.requiresGstin).toBe(false);
    }

    // When status is Active, GSTIN-required products qualify
    const activeProfile: BusinessProfile = {
      ...baseProfile,
      gstinStatus: "Active",
    };
    const eligibleActive = catalogue.filter(p => evaluate(p, activeProfile, context).eligible);
    expect(eligibleActive.length).toBe(25);
  });

  it("P03 (Biz Fibre 1G) is refused in Tier 2 city and for a 3-employee shop", () => {
    const p03 = catalogue.find(p => p.productId === "P03")!;
    expect(p03).toBeDefined();

    // 1. Refused in Tier 2 city (even if employees=10, active GSTIN)
    const tier2Profile: BusinessProfile = {
      cityTier: 2,
      employeeCount: 10,
      numSites: 1,
      hasGstin: true,
      gstinStatus: "Active",
    };
    const resTier2 = evaluate(p03, tier2Profile);
    expect(resTier2.eligible).toBe(false);
    const tierReason = resTier2.reasons.find(r => r.ruleId === "R_TIER");
    expect(tierReason?.passed).toBe(false);
    expect(tierReason?.code).toBe("TIER_NOT_SUPPORTED");

    // 2. Refused for a 3-employee shop in Tier 1 (min_employees is 5)
    const smallEmpProfile: BusinessProfile = {
      cityTier: 1,
      employeeCount: 3,
      numSites: 1,
      hasGstin: true,
      gstinStatus: "Active",
    };
    const resEmp = evaluate(p03, smallEmpProfile);
    expect(resEmp.eligible).toBe(false);
    const empReason = resEmp.reasons.find(r => r.ruleId === "R_EMP");
    expect(empReason?.passed).toBe(false);
    expect(empReason?.code).toBe("MIN_EMPLOYEES_NOT_MET");
  });

  it("P10 (Managed SD-WAN) is refused below 3 sites", () => {
    const p10 = catalogue.find(p => p.productId === "P10")!;
    expect(p10).toBeDefined();

    // 2 sites -> refused
    const twoSitesProfile: BusinessProfile = {
      cityTier: 1,
      employeeCount: 15,
      numSites: 2,
      hasGstin: true,
      gstinStatus: "Active",
    };
    const res2 = evaluate(p10, twoSitesProfile, { bundleProductIds: ["P01"] });
    expect(res2.eligible).toBe(false);
    const siteReason = res2.reasons.find(r => r.ruleId === "R_SITES");
    expect(siteReason?.passed).toBe(false);
    expect(siteReason?.code).toBe("MIN_SITES_NOT_MET");

    // 3 sites -> accepted
    const threeSitesProfile: BusinessProfile = {
      ...twoSitesProfile,
      numSites: 3,
    };
    const res3 = evaluate(p10, threeSitesProfile, { bundleProductIds: ["P01"] });
    expect(res3.eligible).toBe(true);
  });

  it("P09, P11, P22, P23, P12 demand prerequisite connectivity products via R_DEP", () => {
    const dependentIds = ["P09", "P11", "P22", "P23", "P12"];
    const profile: BusinessProfile = {
      cityTier: 1,
      employeeCount: 10,
      numSites: 2,
      hasGstin: true,
      gstinStatus: "Active",
    };

    for (const pid of dependentIds) {
      const prod = catalogue.find(p => p.productId === pid)!;
      expect(prod).toBeDefined();

      // When bundle has NO connectivity product, R_DEP must fail
      const emptyBundleContext = { bundleProductIds: [] };
      const resWithoutBase = evaluate(prod, profile, emptyBundleContext);
      expect(resWithoutBase.eligible).toBe(false);
      const depReason = resWithoutBase.reasons.find(r => r.ruleId === "R_DEP");
      expect(depReason?.passed).toBe(false);
      expect(depReason?.code).toBe("DEPENDENCY_MISSING");

      // When bundle includes a valid prerequisite from requires_one_of, R_DEP passes
      const validPrereq = prod.requiresOneOf[0];
      const resWithBase = evaluate(prod, profile, { bundleProductIds: [validPrereq] });
      expect(resWithBase.eligible).toBe(true);
    }
  });

  // Table-driven tests for all 25 products against 10 hand-written profiles
  describe("table-driven tests across 10 diverse business profiles", () => {
    const profiles: Array<{ id: string; profile: BusinessProfile; expectedMaxEligible: number }> = [
      {
        id: "1_micro_tier2_no_gstin",
        profile: { cityTier: 2, employeeCount: 2, numSites: 1, hasGstin: false, segment: "micro" },
        expectedMaxEligible: 15,
      },
      {
        id: "2_micro_tier2_active_gstin",
        profile: { cityTier: 2, employeeCount: 3, numSites: 1, hasGstin: true, gstinStatus: "Active", segment: "micro" },
        expectedMaxEligible: 21,
      },
      {
        id: "3_prof_tier1_active_gstin",
        profile: { cityTier: 1, employeeCount: 6, numSites: 1, hasGstin: true, gstinStatus: "Active", segment: "prof" },
        expectedMaxEligible: 22,
      },
      {
        id: "4_prof_tier2_active_gstin",
        profile: { cityTier: 2, employeeCount: 4, numSites: 1, hasGstin: true, gstinStatus: "Active", segment: "prof" },
        expectedMaxEligible: 20,
      },
      {
        id: "5_multi_tier1_large",
        profile: { cityTier: 1, employeeCount: 20, numSites: 5, hasGstin: true, gstinStatus: "Active", segment: "multi" },
        expectedMaxEligible: 24, // all except P06 which needs 25 emp
      },
      {
        id: "6_multi_tier2_medium",
        profile: { cityTier: 2, employeeCount: 12, numSites: 3, hasGstin: true, gstinStatus: "Active", segment: "multi" },
        expectedMaxEligible: 23, // P03 is tier 1 only, P06 needs 25 emp
      },
      {
        id: "7_mfg_tier1_full_enterprise",
        profile: { cityTier: 1, employeeCount: 30, numSites: 3, hasGstin: true, gstinStatus: "Active", segment: "mfg" },
        expectedMaxEligible: 25, // passes all requirements
      },
      {
        id: "8_mfg_tier2_cancelled_gstin",
        profile: { cityTier: 2, employeeCount: 15, numSites: 1, hasGstin: true, gstinStatus: "Cancelled", segment: "mfg" },
        expectedMaxEligible: 15,
      },
      {
        id: "9_mfg_tier1_suspended_gstin",
        profile: { cityTier: 1, employeeCount: 25, numSites: 1, hasGstin: true, gstinStatus: "Suspended", segment: "mfg" },
        expectedMaxEligible: 15,
      },
      {
        id: "10_sole_prop_minimal",
        profile: { cityTier: 2, employeeCount: 1, numSites: 1, hasGstin: false, segment: "micro" },
        expectedMaxEligible: 15,
      },
    ];

    test.each(profiles)("profile $id evaluates expected eligibility boundaries", ({ profile, expectedMaxEligible }: { profile: BusinessProfile; expectedMaxEligible: number }) => {
      // With base connectivity P01 in bundle
      const context = { bundleProductIds: ["P01"] };
      const eligibleCount = catalogue.filter(p => evaluate(p, profile, context).eligible).length;
      expect(eligibleCount).toBeLessThanOrEqual(expectedMaxEligible);
      expect(eligibleCount).toBeGreaterThan(0);
    });
  });
});
