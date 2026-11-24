import { describe, it, expect } from "vitest";
import { TOPSIS_WEIGHTS, rankAlternatives, type RankingInput } from "@/domain/ranking";

const alt = (productId: string, price: number, segmentFit: number, installSpeed: number, popularity: number): RankingInput =>
  ({ productId, price, segmentFit, installSpeed, popularity });

describe("domain/ranking (TOPSIS)", () => {
  it("weights sum to 1", () => {
    const sum = Object.values(TOPSIS_WEIGHTS).reduce((s, w) => s + w, 0);
    expect(sum).toBeCloseTo(1, 10);
  });

  it("matches the hand-computed A/B/C matrix", () => {
    // A: price 1000, fit 1, install 5, pop 10 | B: 2000, 1, 3, 30 | C: 1500, 0, 7, 20
    const ranked = rankAlternatives([alt("C", 1500, 0, 7, 20), alt("A", 1000, 1, 5, 10), alt("B", 2000, 1, 3, 30)]);
    expect(ranked.map(r => r.productId)).toEqual(["A", "B", "C"]);
    expect(ranked.map(r => r.rank)).toEqual([1, 2, 3]);
    expect(ranked[0].closeness).toBeCloseTo(0.7343, 3);
    expect(ranked[1].closeness).toBeCloseTo(0.6517, 3);
    expect(ranked[2].closeness).toBeCloseTo(0.2399, 3);
  });

  it("gives a single alternative closeness 1", () => {
    const [only] = rankAlternatives([alt("X", 500, 0, 4, 0)]);
    expect(only.closeness).toBe(1);
    expect(only.rank).toBe(1);
  });

  it("gives all-identical alternatives 0.5 and breaks ties by productId", () => {
    const ranked = rankAlternatives([alt("P3", 100, 1, 2, 5), alt("P1", 100, 1, 2, 5), alt("P2", 100, 1, 2, 5)]);
    expect(ranked.map(r => r.productId)).toEqual(["P1", "P2", "P3"]);
    for (const r of ranked) expect(r.closeness).toBe(0.5);
  });

  it("never produces NaN when a column is all zero", () => {
    const ranked = rankAlternatives([alt("A", 100, 0, 2, 0), alt("B", 200, 0, 3, 0)]);
    for (const r of ranked) {
      expect(Number.isNaN(r.closeness)).toBe(false);
      for (const b of Object.values(r.breakdown)) {
        expect(Number.isNaN(b.raw)).toBe(false);
        expect(Number.isNaN(b.weighted)).toBe(false);
      }
    }
    expect(ranked[0].productId).toBe("A");
    expect(ranked[0].breakdown.popularity.weighted).toBe(0);
  });

  it("returns an empty list for no alternatives", () => {
    expect(rankAlternatives([])).toEqual([]);
  });
});
