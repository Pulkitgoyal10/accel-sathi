import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseCatalogue, type Product } from "@/domain/catalogue";
import { buildBundle } from "@/domain/bundle";
import { quote } from "@/domain/quote";

describe("domain/quote", () => {
  const catPath = path.resolve(__dirname, "../../src/server/data/catalogue.json");
  const catalogue: Product[] = parseCatalogue(JSON.parse(fs.readFileSync(catPath, "utf8")));

  it("quote totals equal the exact sum of bundle items", () => {
    const profile = {
      cityTier: 1,
      numSites: 2,
      employeeCount: 5,
      hasGstin: true,
      gstinStatus: "Active",
    };

    const bundle = buildBundle(
      profile,
      { productIds: ["P01", "P07", "P20"] },
      { catalogue, priceMode: "mid" }
    );

    const q = quote(bundle);

    const expectedMonthly = bundle.items.reduce((sum, item) => sum + item.totalMonthlyInr, 0);
    const expectedSetup = bundle.items.reduce((sum, item) => sum + item.oneTimeSetupInr, 0);

    expect(q.monthlyTotalInr).toBe(expectedMonthly);
    expect(q.oneTimeSetupInr).toBe(expectedSetup);
    expect(q.receipt.totalMonthlyInr).toBe(expectedMonthly);
    expect(q.receipt.totalSetupInr).toBe(expectedSetup);
  });

  it("quote output is strictly deterministic for identical input", () => {
    const profile = {
      cityTier: 2,
      numSites: 1,
      employeeCount: 3,
      hasGstin: false,
    };

    const bundle1 = buildBundle(profile, { productIds: ["P01", "P07"] }, { catalogue });
    const bundle2 = buildBundle(profile, { productIds: ["P01", "P07"] }, { catalogue });

    const quote1 = quote(bundle1, { yearlyDiscountPercent: 10 });
    const quote2 = quote(bundle2, { yearlyDiscountPercent: 10 });

    expect(JSON.stringify(quote1)).toBe(JSON.stringify(quote2));
  });

  it("correctly computes yearly-plan with configurable discount and flags 'pricing to confirm'", () => {
    const profile = {
      cityTier: 1,
      numSites: 1,
      employeeCount: 4,
      hasGstin: true,
      gstinStatus: "Active",
    };

    const bundle = buildBundle(profile, { productIds: ["P02"] }, { catalogue, priceMode: "mid" });
    const monthlyTotal = bundle.monthlyTotalInr;

    // Test with default 10%
    const q10 = quote(bundle, { yearlyDiscountPercent: 10 });
    expect(q10.yearlyPlan.discountPercent).toBe(10);
    expect(q10.yearlyPlan.flag).toBe("pricing to confirm");
    expect(q10.yearlyPlan.monthlyEquivalentInr).toBe(Math.round(monthlyTotal * 0.9));
    expect(q10.yearlyPlan.annualTotalInr).toBe(Math.round(monthlyTotal * 0.9) * 12);
    expect(q10.yearlyPlan.annualSavingsInr).toBe(monthlyTotal * 12 - q10.yearlyPlan.annualTotalInr);

    // Test with configurable 15%
    const q15 = quote(bundle, { yearlyDiscountPercent: 15 });
    expect(q15.yearlyPlan.discountPercent).toBe(15);
    expect(q15.yearlyPlan.monthlyEquivalentInr).toBe(Math.round(monthlyTotal * 0.85));
  });

  it("produces structured receipt with rule IDs and translation keys", () => {
    const profile = {
      cityTier: 1,
      numSites: 1,
      employeeCount: 2,
      hasGstin: false,
    };

    // P09 triggers auto-addition of P01
    const bundle = buildBundle(profile, { productIds: ["P09"] }, { catalogue });
    const q = quote(bundle);

    expect(q.receipt.lines.length).toBe(2);
    for (const line of q.receipt.lines) {
      expect(line.ruleIds.length).toBeGreaterThan(0);
      expect(line.reasonKey.startsWith("receipt.reason.")).toBe(true);
      expect(line.reasonParams.productName).toBeDefined();
    }
  });

  it("handles receipt reasons across all categories and held item reasons", () => {
    // Build bundle with multiple categories and held items
    const profile = {
      cityTier: 2,
      numSites: 1,
      employeeCount: 2,
      hasGstin: false,
    };

    const bundle = buildBundle(
      profile,
      { productIds: ["P01", "P07", "P16", "P20", "P25", "P03", "P10", "P06"] },
      { catalogue }
    );

    const q = quote(bundle);
    expect(q.receipt.lines.length).toBeGreaterThan(0);
    expect(q.receipt.heldLines.length).toBeGreaterThan(0);

    for (const h of q.receipt.heldLines) {
      expect(h.ruleIds.length).toBeGreaterThan(0);
      expect(h.reasonKey.startsWith("receipt.held.")).toBe(true);
    }
  });
});
