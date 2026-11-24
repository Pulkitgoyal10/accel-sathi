// @vitest-environment node

import { describe, it, expect } from "vitest";
import { getCatalogue } from "@/server/data";
import { splitByGstin, mergePickedProducts } from "@/domain/browse";
import { getRule } from "@/domain/rules";
import type { BusinessProfile } from "@/domain/eligibility";

const catalogue = getCatalogue();
const noGstin = { hasGstin: false } as BusinessProfile;
const r = getRule("R_GSTIN")!;

describe("splitByGstin (R_GSTIN, hasGstin:false)", () => {
  const split = splitByGstin(catalogue);

  it("covers the whole catalogue exactly once", () => {
    expect(split.total).toBe(catalogue.length);
    expect(split.available.length + split.needGstin.length).toBe(catalogue.length);
    const ids = [...split.available, ...split.needGstin].map((p) => p.productId);
    expect(new Set(ids).size).toBe(catalogue.length);
  });

  it("matches what R_GSTIN computes for each product (computed, not literal)", () => {
    const expectedAvailable = catalogue.filter((p) => r.run!(p, noGstin)!.passed).map((p) => p.productId);
    const expectedNeed = catalogue.filter((p) => !r.run!(p, noGstin)!.passed).map((p) => p.productId);
    expect(split.available.map((p) => p.productId)).toEqual(expectedAvailable);
    expect(split.needGstin.map((p) => p.productId)).toEqual(expectedNeed);
    expect(split.available.length).toBeGreaterThan(0);
    expect(split.needGstin.length).toBeGreaterThan(0);
  });

  it("tags every product that needs a GSTIN with R_GSTIN's own reason text", () => {
    for (const p of split.needGstin) {
      const source = catalogue.find((c) => c.productId === p.productId)!;
      expect(p.gstinRuleId).toBe("R_GSTIN");
      expect(p.gstinReason).toBe(r.run!(source, noGstin)!.message);
    }
    for (const p of split.available) {
      expect(p.gstinReason).toBeUndefined();
    }
  });

  it("follows the catalogue data: flipping requiresGstin moves a product", () => {
    const first = catalogue[0];
    const flipped = catalogue.map((p) => (p === first ? { ...p, requiresGstin: !p.requiresGstin } : p));
    const before = split.available.some((p) => p.productId === first.productId);
    const after = splitByGstin(flipped).available.some((p) => p.productId === first.productId);
    expect(after).toBe(!before);
  });
});

describe("mergePickedProducts", () => {
  const bySlot = new Map<string, string[]>();
  for (const p of catalogue) bySlot.set(p.slot, [...(bySlot.get(p.slot) ?? []), p.productId]);
  const [multiSlot, multiIds] = [...bySlot.entries()].find(([, ids]) => ids.length >= 2)!;
  const other = catalogue.find((p) => p.slot !== multiSlot)!;

  it("replaces the bundle item in the picked product's slot", () => {
    const [a, b] = multiIds;
    const merged = mergePickedProducts([a, other.productId], [b], catalogue);
    expect(merged).toEqual([other.productId, b]);
  });

  it("keeps unrelated items and does not duplicate a pick already in the bundle", () => {
    const [a] = multiIds;
    expect(mergePickedProducts([a, other.productId], [a], catalogue)).toEqual([other.productId, a]);
  });

  it("ignores unknown IDs and returns the bundle unchanged when nothing valid is picked", () => {
    expect(mergePickedProducts([other.productId], ["P99"], catalogue)).toEqual([other.productId]);
    expect(mergePickedProducts([other.productId], [], catalogue)).toEqual([other.productId]);
  });
});
