/**
 * src/domain/ranking.ts
 * Pure TOPSIS ranking of substitutable products (same catalogue slot).
 * Deterministic: same input gives same output. Zero I/O, no framework imports.
 */

import type { Product } from "./catalogue";

export const TOPSIS_WEIGHTS = {
  price: 0.35,
  segmentFit: 0.3,
  installSpeed: 0.2,
  popularity: 0.15,
} as const;

export type Criterion = keyof typeof TOPSIS_WEIGHTS;

/** price and installSpeed are costs (lower is better); segmentFit and popularity are benefits. */
const CRITERION_KIND: Record<Criterion, "cost" | "benefit"> = {
  price: "cost",
  segmentFit: "benefit",
  installSpeed: "cost",
  popularity: "benefit",
};

const CRITERIA = Object.keys(TOPSIS_WEIGHTS) as Criterion[];

/** Raw criterion values for one alternative. */
export interface RankingInput {
  productId: string;
  /** Display name, passed through untouched so the UI can label losing alternatives. */
  productName?: string;
  /** Unit monthly price x quantity, in INR. */
  price: number;
  /** 1 if the product targets the profile segment, else 0. */
  segmentFit: number;
  /** Typical install days. */
  installSpeed: number;
  /** Demand count for this segment (0 when unknown). */
  popularity: number;
}

export interface RankedAlternative {
  productId: string;
  productName?: string;
  closeness: number;
  rank: number;
  breakdown: Record<Criterion, { raw: number; weighted: number }>;
}

/** 1 if the product targets the segment, else 0. */
export function segmentFitOf(product: Pick<Product, "targetSegments">, segment: string | undefined): number {
  return segment !== undefined && product.targetSegments.includes(segment) ? 1 : 0;
}

/**
 * Ranks alternatives with TOPSIS: vector normalisation, weighting, distance to the
 * ideal and anti-ideal points, closeness = d- / (d+ + d-). Best first; ties by productId.
 */
export function rankAlternatives(alternatives: RankingInput[]): RankedAlternative[] {
  if (alternatives.length === 0) return [];

  // Vector norm per criterion; a zero column contributes 0 for everyone.
  const norm = {} as Record<Criterion, number>;
  for (const c of CRITERIA) {
    norm[c] = Math.sqrt(alternatives.reduce((s, a) => s + a[c] * a[c], 0));
  }

  const weighted = alternatives.map(a => {
    const w = {} as Record<Criterion, number>;
    for (const c of CRITERIA) {
      w[c] = norm[c] === 0 ? 0 : (a[c] / norm[c]) * TOPSIS_WEIGHTS[c];
    }
    return w;
  });

  const ideal = {} as Record<Criterion, number>;
  const anti = {} as Record<Criterion, number>;
  for (const c of CRITERIA) {
    const col = weighted.map(w => w[c]);
    const lo = Math.min(...col);
    const hi = Math.max(...col);
    ideal[c] = CRITERION_KIND[c] === "cost" ? lo : hi;
    anti[c] = CRITERION_KIND[c] === "cost" ? hi : lo;
  }

  const scored = alternatives.map((a, i) => {
    let dPlus = 0;
    let dMinus = 0;
    for (const c of CRITERIA) {
      dPlus += (weighted[i][c] - ideal[c]) ** 2;
      dMinus += (weighted[i][c] - anti[c]) ** 2;
    }
    dPlus = Math.sqrt(dPlus);
    dMinus = Math.sqrt(dMinus);

    let closeness: number;
    if (alternatives.length === 1) closeness = 1;
    else if (dPlus + dMinus === 0) closeness = 0.5;
    else closeness = dMinus / (dPlus + dMinus);

    const breakdown = {} as RankedAlternative["breakdown"];
    for (const c of CRITERIA) {
      breakdown[c] = { raw: a[c], weighted: weighted[i][c] };
    }
    return { productId: a.productId, ...(a.productName !== undefined ? { productName: a.productName } : {}), closeness, breakdown };
  });

  scored.sort((x, y) => y.closeness - x.closeness || (x.productId < y.productId ? -1 : x.productId > y.productId ? 1 : 0));

  return scored.map((s, idx) => ({ ...s, rank: idx + 1 }));
}
