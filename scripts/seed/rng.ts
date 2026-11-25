import { Faker, en, en_IN } from "@faker-js/faker";
import { createHash } from "node:crypto";

export function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** An independent, deterministic faker per module, so module order never changes the data. */
export function fakerFor(seed: number, label: string): Faker {
  const f = new Faker({ locale: [en_IN, en] });
  f.seed(hash32(`${seed}:${label}`));
  return f;
}

/**
 * Exact quota allocation (largest remainder), shuffled. `total` labels in the given proportions,
 * so shares do not depend on sampling noise or on the scale factor.
 */
export function allocate<T>(f: Faker, total: number, weights: ReadonlyArray<readonly [T, number]>): T[] {
  const sum = weights.reduce((a, [, w]) => a + w, 0);
  const raw = weights.map(([, w]) => (w / sum) * total);
  const base = raw.map(Math.floor);
  let left = total - base.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    base[i]++;
    left--;
  }
  const out: T[] = [];
  weights.forEach(([label], i) => {
    for (let k = 0; k < base[i]; k++) out.push(label);
  });
  return f.helpers.shuffle(out);
}

/** Make arr[i] === value by swapping with another unpinned slot, keeping the multiset (and so the shares). */
export function pin<T>(arr: T[], i: number, value: T, pinned: Set<number>): void {
  if (arr[i] !== value) {
    const j = arr.findIndex((v, k) => v === value && !pinned.has(k));
    if (j >= 0) [arr[i], arr[j]] = [arr[j], arr[i]];
    else arr[i] = value;
  }
  pinned.add(i);
}

export function pickWeighted<T>(f: Faker, entries: ReadonlyArray<readonly [T, number]>): T {
  const sum = entries.reduce((a, [, w]) => a + w, 0);
  let r = f.number.float({ min: 0, max: sum });
  for (const [v, w] of entries) {
    if ((r -= w) < 0) return v;
  }
  return entries[entries.length - 1][0];
}

export const pad = (n: number, w = 5) => String(n).padStart(w, "0");
export const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "");
