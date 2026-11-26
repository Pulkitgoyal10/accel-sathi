import { describe, it, expect } from "vitest";
import catalogueJson from "../../src/server/data/catalogue.json";
import { ADDON_SLOTS, pickPrerequisite } from "@/domain/bundle";
import { parseCatalogue } from "@/domain/catalogue";
import { evaluate, type BusinessProfile } from "@/domain/eligibility";
import { boughtTogether, installEstimate, MAX_COMPANIONS, productVerdict } from "@/domain/productPage";
import { computeTrackerTimeline } from "@/domain/tracker";
import { buildBundle } from "@/domain/bundle";

const catalogue = parseCatalogue(catalogueJson);
const byId = new Map(catalogue.map((p) => [p.productId, p]));

/** Every combination of the facts the rules read. */
const PROFILES: BusinessProfile[] = [1, 2].flatMap((cityTier) =>
  [1, 3, 5, 10, 25, 200].flatMap((employeeCount) =>
    [1, 3, 12].flatMap((numSites) =>
      [
        { hasGstin: false, gstinStatus: null },
        { hasGstin: true, gstinStatus: "Active" },
        { hasGstin: true, gstinStatus: "Cancelled" },
      ].map((g) => ({ cityTier, employeeCount, numSites, segment: "prof", ...g }))
    )
  )
);
const guestLike: BusinessProfile = { cityTier: 2, employeeCount: 1, numSites: 1, hasGstin: false, gstinStatus: null };

describe("'Works for you?'", () => {
  const gstinProducts = catalogue.filter((p) => p.requiresGstin);

  it("blocks every GSTIN-required product for a no-GSTIN guest, with R_GSTIN's own reason", () => {
    expect(gstinProducts.length).toBeGreaterThan(0);
    for (const p of gstinProducts) {
      const v = productVerdict(p);
      expect(v.status, p.productId).toBe("blocked");
      expect(v.basis).toBe("guest");
      const r = v.reasons.find((x) => x.ruleId === "R_GSTIN")!;
      expect(r.passed).toBe(false);
      expect(r.message).toBe(evaluate(p, guestLike).reasons.find((x) => x.ruleId === "R_GSTIN")!.message);
    }
  });

  it("flips when the saved profile has an active GSTIN and meets the minimums", () => {
    for (const p of gstinProducts) {
      const big: BusinessProfile = { cityTier: 1, employeeCount: 500, numSites: 50, hasGstin: true, gstinStatus: "Active" };
      const withGstin = productVerdict(p, big);
      expect(withGstin.status, p.productId).toBe("works");
      expect(withGstin.reasons.find((r) => r.ruleId === "R_GSTIN")!.passed).toBe(true);
      const without = productVerdict(p, { ...big, hasGstin: false, gstinStatus: null });
      expect(without.status).toBe("blocked");
      expect(without.reasons[0]).toMatchObject({ ruleId: "R_GSTIN", passed: false });
    }
  });

  it("with a saved profile, matches the rules engine for every product and profile", () => {
    for (const p of catalogue) {
      for (const profile of PROFILES) {
        const expected = evaluate(p, profile, { checkDependencies: false }).eligible ? "works" : "blocked";
        expect(productVerdict(p, profile).status).toBe(expected);
      }
    }
  });

  it("never claims a guest passes a minimum it could not check", () => {
    for (const p of catalogue) {
      const v = productVerdict(p);
      const hasMinimum = p.minEmployees > 1 || p.minSites > 1 || p.availableCityTiers.length === 1;
      if (v.status === "works") expect(hasMinimum, p.productId).toBe(false);
      expect(v.unchecked.length > 0).toBe(hasMinimum);
    }
  });
});

describe("'Frequently bought together'", () => {
  const everyone: (BusinessProfile | undefined)[] = [undefined, ...PROFILES];
  const popular = { P09: 50, P23: 40, P11: 30, P07: 20, P08: 10 };

  it("never offers an ineligible product, nor drags one in, for any product and profile", () => {
    let offered = 0;
    for (const product of catalogue) {
      for (const profile of everyone) {
        const p = profile ?? guestLike;
        const companions = boughtTogether(product, catalogue, profile, popular);
        expect(companions.length).toBeLessThanOrEqual(MAX_COMPANIONS);
        for (const c of companions) {
          offered++;
          const ids = [c.productId, ...(c.alsoAdds ? [c.alsoAdds.productId] : [])];
          for (const id of ids) {
            expect(evaluate(byId.get(id)!, p, { checkDependencies: false }).eligible, `${product.productId} → ${id}`).toBe(true);
          }
          expect(byId.get(c.productId)!.slot).not.toBe(product.slot);

          // R_DEP: whatever is offered can actually be met by what would be in the bundle.
          const dependent = byId.get(c.productId)!;
          if (dependent.requiresOneOf.length > 0) {
            const present = [
              ...(evaluate(product, p, { checkDependencies: false }).eligible ? [product.productId] : []),
              ...companions.filter((x) => x.relation === "base").map((x) => x.productId),
              ...(c.alsoAdds ? [c.alsoAdds.productId] : []),
            ];
            expect(dependent.requiresOneOf.some((id) => present.includes(id)), `${product.productId} → ${c.productId}`).toBe(true);
          }
        }
        expect(new Set(companions.map((c) => byId.get(c.productId)!.slot)).size).toBe(companions.length);
      }
    }
    expect(offered).toBeGreaterThan(100);
  });

  it("never drags in a second product for the same job as this one or its base", () => {
    for (const product of catalogue) {
      for (const profile of everyone) {
        const companions = boughtTogether(product, catalogue, profile, popular);
        const taken = [product.slot, ...companions.filter((c) => c.relation === "base").map((c) => byId.get(c.productId)!.slot)];
        for (const c of companions) {
          if (c.alsoAdds) expect(taken, `${product.productId} → ${c.productId}`).not.toContain(byId.get(c.alsoAdds.productId)!.slot);
        }
      }
    }
  });

  it("puts the base connection first: the same one a quote would auto-add", () => {
    const cctv = catalogue.find((p) => p.slot === "cctv")!;
    const [first] = boughtTogether(cctv, catalogue);
    expect(first.relation).toBe("base");
    expect(first.productId).toBe(pickPrerequisite(cctv, guestLike, byId)!.product.productId);
  });

  it("add-ons come from the add-on slots", () => {
    for (const product of catalogue) {
      for (const c of boughtTogether(product, catalogue).filter((x) => x.relation === "addon")) {
        expect(ADDON_SLOTS as readonly string[]).toContain(byId.get(c.productId)!.slot);
      }
    }
  });

  it("discloses the base an add-on would also add", () => {
    const sms = catalogue.find((p) => p.slot === "email")!;
    const disclosed = boughtTogether(sms, catalogue, undefined, popular).filter((c) => c.alsoAdds);
    expect(disclosed.length).toBeGreaterThan(0);
    for (const c of disclosed) expect(byId.get(c.productId)!.requiresOneOf).toContain(c.alsoAdds!.productId);
  });

  it("orders add-ons by demand", () => {
    const email = catalogue.find((p) => p.slot === "email")!;
    const first = (counts: Record<string, number>) => boughtTogether(email, catalogue, undefined, counts)[0].productId;
    expect(first({ P23: 99 })).toBe("P23");
    expect(first({ P09: 99 })).toBe("P09");
  });
});

describe("install estimate", () => {
  it("is the tracker's own range for that product", () => {
    for (const p of catalogue) {
      const bundle = buildBundle(
        { cityTier: 1, employeeCount: 500, numSites: 50, hasGstin: true, gstinStatus: "Active" },
        { productIds: [p.productId] },
        { catalogue }
      );
      const only = bundle.items.filter((i) => i.productId === p.productId);
      const t = computeTrackerTimeline({ ...bundle, items: only, maxTypicalInstallDays: p.typicalInstallDays });
      expect(installEstimate(p)).toEqual({ min: t.installRangeMinDays, max: t.installRangeMaxDays });
    }
  });
});
