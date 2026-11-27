/** V8b: the lab's presets equal the published scenario table, and the stream is fixed by its seed. */
import { describe, it, expect } from "vitest";
import aggregates from "../../src/data/aggregates.json";
import { impactBase, inputsForRates, runImpactModel } from "../../src/domain/impactModel";
import { advanceSim, emptySim, SIM_STAGES } from "../../src/domain/impactSim";

const base = impactBase(aggregates);

describe("impactModel", () => {
  it("reproduces scenarioTable exactly: customers, CAC and stage rates", () => {
    for (const row of aggregates.scenarioTable) {
      const out = runImpactModel(base, inputsForRates(base, row.rates));
      expect([row.name, out.customers, out.cacInr]).toEqual([row.name, row.computedCustomers, row.computedCacInr]);
      expect(out.rates).toEqual(row.rates);
    }
    const presets = ["Conservative", "Base", "Stretch"].map((n) => runImpactModel(base, inputsForRates(base, aggregates.scenarioTable.find((s) => s.name === n)!.rates)).customers);
    expect(presets).toEqual([436, 473, 580]);
  });

  it("measures lift against 368, and each slider moves the result the right way", () => {
    const today = inputsForRates(base, aggregates.scenarioTable[0].rates);
    const start = runImpactModel(base, today);
    expect(start).toMatchObject({ customers: 368, lift: 0, gstinExtra: 0 });
    for (const better of [{ visitDropCutPct: 20 }, { quoteDropCutPct: 20 }, { kycFailurePct: 20 }, { gstinGapClosedPct: 10 }, { contactRate: 75 }, { activationRate: 70 }]) {
      const out = runImpactModel(base, { ...today, ...better });
      expect(out.customers, JSON.stringify(better)).toBeGreaterThan(368);
      expect(out.cacInr).toBeLessThan(start.cacInr);
    }
  });
});

describe("impactSim", () => {
  const rates = aggregates.scenarioTable[1].rates;
  const reasons = aggregates.dropReasonsByStage as Record<string, Record<string, number>>;

  it("is fixed by the seed, however the leads are batched", () => {
    const once = advanceSim(emptySim(7), 500, rates, reasons);
    const inSteps = advanceSim(advanceSim(emptySim(7), 200, rates, reasons), 300, rates, reasons);
    expect(inSteps).toEqual(once);
    expect(advanceSim(emptySim(8), 500, rates, reasons)).not.toEqual(once);
  });

  it("accounts for every lead and only uses real drop reasons", () => {
    const sim = advanceSim(emptySim(), 20_000, rates, reasons);
    SIM_STAGES.slice(0, -1).forEach((stage, i) => {
      const lost = Object.values(sim.drops[stage]).reduce((a, b) => a + b, 0);
      expect(lost).toBe(sim.reached[i] - sim.reached[i + 1]);
      for (const reason of Object.keys(sim.drops[stage])) expect(reasons[stage]).toHaveProperty([reason]);
      expect(Math.abs((sim.reached[i + 1] / sim.reached[i]) * 100 - rates[i])).toBeLessThan(2);
    });
  });
});
