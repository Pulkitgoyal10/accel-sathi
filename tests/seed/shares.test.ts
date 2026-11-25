// @vitest-environment node
import { describe, it, expect } from "vitest";
import { gstinShare, languageShares, segmentShares, stepRatesBaseline, stepRatesConservative } from "../../scripts/seed/aggregates";
import { STAGES } from "../../scripts/seed/events";
import { STATUS_WEIGHTS } from "../../scripts/seed/orders";
import { METHOD_WEIGHTS } from "../../scripts/seed/payments";
import { buildWorld } from "../../scripts/seed/world";
import { testConfig } from "./helpers";
import agg from "../../src/data/aggregates.json";

const share = <T,>(xs: T[], pick: (x: T) => string): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const x of xs) out[pick(x)] = (out[pick(x)] ?? 0) + 1;
  for (const k of Object.keys(out)) out[k] = (out[k] / xs.length) * 100;
  return out;
};
const expectShares = (actual: Record<string, number>, expected: ReadonlyArray<readonly [string, number]>, points = 3) => {
  const sum = expected.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of expected) expect(Math.abs((actual[k] ?? 0) - (w / sum) * 100), k).toBeLessThanOrEqual(points);
};

describe.each([0.05, 0.5, 1])("shares at SEED_SCALE=%s", (scale) => {
  const w = buildWorld(testConfig(scale));

  it("segment mix follows aggregates.segmentTable", () => {
    expectShares(share(w.profiles, (p) => p.segment), segmentShares);
  });
  it("language mix follows aggregates.languageMix", () => {
    expectShares(share(w.users, (u) => u.language as string), languageShares);
  });
  it("GSTIN presence follows aggregates, per segment", () => {
    for (const [seg] of segmentShares) {
      const ps = w.profiles.filter((p) => p.segment === seg);
      expect(Math.abs((ps.filter((p) => p.hasGstin).length / ps.length) * 100 - gstinShare[seg] * 100), seg).toBeLessThanOrEqual(8);
    }
    const all = (w.profiles.filter((p) => p.hasGstin).length / w.profiles.length) * 100;
    expect(Math.abs(all - agg.gstinEffect.overall.withGstin.leads / 50)).toBeLessThanOrEqual(3);
  });
  it("order status mix follows the spec", () => {
    expectShares(share(w.orders, (o) => o.status as string), STATUS_WEIGHTS, 3);
  });
  it("payment method mix follows the spec", () => {
    expectShares(share(w.payments, (p) => p.method as string), METHOD_WEIGHTS, 3);
  });
  it("funnel step rates follow baseline, then the Conservative target", () => {
    for (const [variant, rates] of [["baseline", stepRatesBaseline], ["with_sathi_simulated", stepRatesConservative]] as const) {
      const ev = w.events.filter((e) => (e.props as { variant: string }).variant === variant);
      const n = (s: string) => ev.filter((e) => e.name === s).length;
      STAGES.slice(1).forEach((st, i) => {
        const actual = (n(st) / n(STAGES[i])) * 100;
        expect(Math.abs(actual - rates[i]), `${variant} ${STAGES[i]}->${st}`).toBeLessThanOrEqual(3);
      });
    }
  });
});

describe("the scale factor does not change the shares", () => {
  it("0.05 and 1 give the same segment, language and status shares within 3 points", () => {
    const a = buildWorld(testConfig(0.05));
    const b = buildWorld(testConfig(1));
    for (const [key, get] of [
      ["segment", (x: typeof a) => share(x.profiles, (p) => p.segment)],
      ["language", (x: typeof a) => share(x.users, (u) => u.language as string)],
      ["status", (x: typeof a) => share(x.orders, (o) => o.status as string)],
    ] as const) {
      const sa = get(a);
      const sb = get(b);
      for (const k of new Set([...Object.keys(sa), ...Object.keys(sb)])) expect(Math.abs((sa[k] ?? 0) - (sb[k] ?? 0)), `${key}:${k}`).toBeLessThanOrEqual(3);
    }
  });
});
