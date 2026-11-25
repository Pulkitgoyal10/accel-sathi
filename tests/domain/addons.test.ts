import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseCatalogue, type Product } from "@/domain/catalogue";
import { quote } from "@/domain/quote";
import {
  ADDON_SLOTS,
  addonCandidates,
  buildBundle,
  changedRuleIds,
  getProductPrice,
  type LeadProfileWithDevices,
} from "@/domain/bundle";

const catPath = path.resolve(__dirname, "../../src/server/data/catalogue.json");
const catalogue: Product[] = parseCatalogue(JSON.parse(fs.readFileSync(catPath, "utf8")));

// Demo profiles (same shape the advisor builds): kirana = shop, 3 staff, no GSTIN, tier 2.
const kirana: LeadProfileWithDevices = {
  cityTier: 2, employeeCount: 3, numSites: 1, hasGstin: false, gstinStatus: null, segment: "micro",
};
const clinic: LeadProfileWithDevices = {
  cityTier: 1, employeeCount: 6, numSites: 1, hasGstin: true, gstinStatus: "Active", segment: "prof",
};

const bySlot = (slot: string) => catalogue.filter((p) => p.slot === slot);
const isFibre = (p: Product | undefined) => !!p && p.slot === "broadband" && /fibre/i.test(p.productName) && !/airfiber/i.test(p.productName);

/** The kirana's real bundle: category mode, Connectivity, as the advisor builds it (₹2,046 in the review). */
function kiranaBundle() {
  return buildBundle(kirana, { categories: ["Connectivity"] }, { catalogue, priceMode: "mid" });
}

describe("domain/addonCandidates", () => {
  it("only offers products from ADDON_SLOTS that are not already in the bundle", () => {
    const bundle = kiranaBundle();
    const addons = addonCandidates(kirana, bundle, catalogue);
    expect(addons.length).toBeGreaterThan(0);
    const inBundle = new Set(bundle.items.map((i) => i.productId));
    for (const a of addons) {
      expect(ADDON_SLOTS as readonly string[]).toContain(a.slot);
      expect(inBundle.has(a.productId)).toBe(false);
    }
  });

  it("kirana (AirFiber bundle): Static IP discloses a fibre auto-add; CCTV adds nothing", () => {
    const bundle = kiranaBundle();
    expect(bundle.monthlyTotalInr).toBe(2046);
    const base = bundle.items.find((i) => catalogue.find((p) => p.productId === i.productId)?.slot === "broadband");
    expect(base?.productName).toMatch(/AirFiber/);

    const addons = addonCandidates(kirana, bundle, catalogue);
    const staticIp = addons.find((a) => a.slot === "static_ip");
    const cctv = addons.find((a) => a.slot === "cctv");
    expect(staticIp).toBeDefined();
    expect(cctv).toBeDefined();

    expect(staticIp!.alsoAdds).toBeDefined();
    expect(isFibre(catalogue.find((p) => p.productId === staticIp!.alsoAdds!.productId))).toBe(true);
    expect(cctv!.alsoAdds).toBeUndefined();
  });

  it("alsoAdds is exactly what buildBundle's R_DEP adds when the add-on is tapped", () => {
    const bundle = kiranaBundle();
    for (const addon of addonCandidates(kirana, bundle, catalogue)) {
      const next = buildBundle(
        kirana,
        { productIds: [...bundle.items.map((i) => i.productId), addon.productId] },
        { catalogue, priceMode: "mid" },
      );
      const dep = next.additionsForDependency.find((d) => d.addedFor === addon.productId);
      expect(dep?.productId).toBe(addon.alsoAdds?.productId);
      // The card's price is the re-quoted line's unit price.
      const line = next.items.find((i) => i.productId === addon.productId)!;
      expect(line.unitPriceInr).toBe(addon.unitPriceInr);
      expect(line.quantity).toBe(addon.quantity);
    }
  });

  it("each card's monthly, setup and term figures equal what the re-quote actually changes", () => {
    const clinicBundle = buildBundle(clinic, { categories: ["Connectivity"] }, { catalogue, priceMode: "mid" });
    for (const [profile, bundle] of [[kirana, kiranaBundle()], [clinic, clinicBundle]] as const) {
      const before = quote(bundle);
      for (const addon of addonCandidates(profile, bundle, catalogue)) {
        const next = buildBundle(
          profile,
          { productIds: [...bundle.items.map((i) => i.productId), addon.productId] },
          { catalogue, priceMode: "mid" },
        );
        const after = quote(next);
        expect(after.monthlyTotalInr - before.monthlyTotalInr, addon.productId).toBe(addon.addedMonthlyInr);
        expect(after.oneTimeSetupInr - before.oneTimeSetupInr, addon.productId).toBe(addon.addedSetupInr);
        expect(after.contractMonths, addon.productId).toBe(addon.contractMonthsAfter);
        expect(before.contractMonths, addon.productId).toBe(addon.contractMonthsNow);
        if (addon.alsoAdds) {
          const dep = next.items.find((i) => i.productId === addon.alsoAdds!.productId)!;
          expect(dep.totalMonthlyInr).toBe(addon.alsoAdds.monthlyInr);
        }
      }
    }
  });

  it("clinic (fibre already in the bundle): Static IP has no alsoAdds", () => {
    // The clinic's category bundle already picks Static IP; take it out so it is offered as an add-on.
    const full = buildBundle(clinic, { categories: ["Connectivity"] }, { catalogue, priceMode: "mid" });
    const slotOf = (id: string) => catalogue.find((p) => p.productId === id)?.slot;
    const ids = full.items.map((i) => i.productId).filter((id) => slotOf(id) !== "static_ip");
    const bundle = buildBundle(clinic, { productIds: ids }, { catalogue, priceMode: "mid" });
    expect(bundle.items.some((i) => isFibre(catalogue.find((p) => p.productId === i.productId)))).toBe(true);
    const staticIp = addonCandidates(clinic, bundle, catalogue).find((a) => a.slot === "static_ip");
    expect(staticIp).toBeDefined();
    expect(staticIp!.alsoAdds).toBeUndefined();
  });

  it("prices use the same getProductPrice as buildBundle (mid by default)", () => {
    const bundle = kiranaBundle();
    for (const a of addonCandidates(kirana, bundle, catalogue)) {
      const p = catalogue.find((x) => x.productId === a.productId)!;
      expect(a.unitPriceInr).toBe(getProductPrice(p, "mid"));
      expect(a.productName).toBe(p.productName);
    }
  });

  it("never offers a GSTIN-required or tier-ineligible product", () => {
    const template = bySlot("static_ip")[0];
    const gstOnly: Product = { ...template, productId: "ZX1", productName: "GST-only Static IP", requiresGstin: true, requiresOneOf: [] };
    const tier1Only: Product = { ...bySlot("cctv")[0], productId: "ZX2", productName: "Tier-1 CCTV", availableCityTiers: [1], requiresOneOf: [] };
    const cat = [...catalogue, gstOnly, tier1Only];
    const bundle = buildBundle(kirana, { categories: ["Connectivity"] }, { catalogue: cat, priceMode: "mid" });
    const ids = addonCandidates(kirana, bundle, cat).map((a) => a.productId);
    expect(ids).not.toContain("ZX1");
    expect(ids).not.toContain("ZX2");
    // ...and the real catalogue's GSTIN-only products never appear for a no-GSTIN profile.
    for (const id of ids) expect(cat.find((p) => p.productId === id)!.requiresGstin).toBe(false);

    // A clinic with an active GSTIN in tier 1 does see both.
    const clinicBundle = buildBundle(clinic, { categories: ["Connectivity"] }, { catalogue: cat, priceMode: "mid" });
    const clinicIds = addonCandidates(clinic, clinicBundle, cat).map((a) => a.productId);
    expect(clinicIds).toContain("ZX1");
    expect(clinicIds).toContain("ZX2");
  });

  it("leaves out an add-on whose dependency no eligible product can meet", () => {
    const needsGstBase: Product = { ...bySlot("failover")[0], productId: "ZX3", productName: "Needs GST base", requiresOneOf: ["P03", "P05"] };
    const cat = [...catalogue, needsGstBase];
    const bundle = buildBundle(kirana, { categories: ["Connectivity"] }, { catalogue: cat, priceMode: "mid" });
    expect(addonCandidates(kirana, bundle, cat).map((a) => a.productId)).not.toContain("ZX3");
  });
});

describe("domain/changedRuleIds", () => {
  it("names R_DEP when an add-on brings a dependency auto-add, and is empty for a plain add", () => {
    const bundle = kiranaBundle();
    const addons = addonCandidates(kirana, bundle, catalogue);
    const ids = bundle.items.map((i) => i.productId);
    const withStaticIp = buildBundle(kirana, { productIds: [...ids, addons.find((a) => a.slot === "static_ip")!.productId] }, { catalogue });
    const withCctv = buildBundle(kirana, { productIds: [...ids, addons.find((a) => a.slot === "cctv")!.productId] }, { catalogue });
    const same = buildBundle(kirana, { productIds: ids }, { catalogue });

    expect(changedRuleIds(same, withStaticIp)).toEqual(["R_DEP"]);
    expect(changedRuleIds(withStaticIp, same)).toEqual(["R_DEP"]);
    expect(changedRuleIds(same, withCctv)).toEqual([]);
    // Category-mode bundle -> productIds re-quote: products merely not requested any more are not rule changes.
    expect(changedRuleIds(kiranaBundle(), withCctv)).toEqual([]);
  });

  it("names the failing rule of a held product that appears", () => {
    const ids = kiranaBundle().items.map((i) => i.productId);
    const before = buildBundle(kirana, { productIds: ids }, { catalogue });
    const gstOnly = catalogue.find((p) => p.requiresGstin)!;
    const after = buildBundle(kirana, { productIds: [...ids, gstOnly.productId] }, { catalogue });
    expect(changedRuleIds(before, after)).toContain("R_GSTIN");
  });
});
