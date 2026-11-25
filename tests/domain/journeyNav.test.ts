import { describe, expect, it } from "vitest";
import {
  EMPTY_NAV_STATE,
  furthestAllowedStep,
  isOrderLocked,
  isStepReachableBack,
  parseStep,
  previousStep,
  resolveStep,
  type JourneyNavState,
  type JourneyStep,
} from "@/domain/journeyNav";

const s = (over: Partial<JourneyNavState>): JourneyNavState => ({ ...EMPTY_NAV_STATE, ...over });

const STATES: { name: string; state: JourneyNavState; furthest: JourneyStep }[] = [
  { name: "fresh", state: s({}), furthest: 1 },
  { name: "S1 done", state: s({ gstinDone: true }), furthest: 2 },
  { name: "advisor result", state: s({ gstinDone: true, hasAdvisorResult: true }), furthest: 3 },
  { name: "quote selected", state: s({ gstinDone: true, hasAdvisorResult: true, hasQuoteSelection: true }), furthest: 4 },
  {
    name: "kyc done",
    state: s({ gstinDone: true, hasAdvisorResult: true, hasQuoteSelection: true, hasKycSummary: true }),
    furthest: 5,
  },
  // Later flags without the earlier ones must never skip a step.
  { name: "kyc flag only", state: s({ hasKycSummary: true }), furthest: 1 },
  { name: "quote without advisor", state: s({ gstinDone: true, hasQuoteSelection: true }), furthest: 2 },
];

describe("furthestAllowedStep", () => {
  for (const { name, state, furthest } of STATES) {
    it(`${name} → ${furthest}`, () => expect(furthestAllowedStep(state)).toBe(furthest));
  }
});

describe("resolveStep: every requested step × every state", () => {
  for (const { name, state, furthest } of STATES) {
    for (const requested of [1, 2, 3, 4, 5]) {
      const expected = Math.min(requested, furthest);
      it(`${name}: request ${requested} → ${expected}`, () => {
        expect(resolveStep(requested, state)).toBe(expected);
      });
    }
    it(`${name}: no request resumes at ${furthest}`, () => {
      expect(resolveStep(undefined, state)).toBe(furthest);
    });
  }

  it("falls back to the furthest allowed step for junk numbers", () => {
    const state = s({ gstinDone: true });
    for (const bad of [0, -1, 6, 99, 2.5, Number.NaN, Infinity]) {
      expect(resolveStep(bad, state)).toBe(2);
    }
  });

  it("a fresh deep link to step 4 lands on S1", () => {
    expect(resolveStep(4, EMPTY_NAV_STATE)).toBe(1);
  });
});

describe("parseStep", () => {
  it("accepts 1-5 only", () => {
    expect(parseStep("1")).toBe(1);
    expect(parseStep("5")).toBe(5);
    for (const bad of [null, undefined, "", "0", "6", "-1", "2.5", "abc", "1 ", "01", "<script>"]) {
      expect(parseStep(bad as string | null | undefined)).toBeUndefined();
    }
  });
});

describe("isOrderLocked", () => {
  it("locks only once an order exists", () => {
    expect(isOrderLocked(s({}))).toBe(false);
    expect(isOrderLocked(s({ gstinDone: true, hasAdvisorResult: true, hasKycSummary: true }))).toBe(false);
    expect(isOrderLocked(s({ hasOrder: true }))).toBe(true);
  });
});

describe("isStepReachableBack and previousStep", () => {
  const full = STATES[4].state;
  it("only finished earlier steps are reachable", () => {
    expect(isStepReachableBack(2, 4, full)).toBe(true);
    expect(isStepReachableBack(4, 4, full)).toBe(false);
    expect(isStepReachableBack(5, 4, full)).toBe(false);
    expect(isStepReachableBack(1, 2, EMPTY_NAV_STATE)).toBe(true);
    expect(isStepReachableBack(2, 3, EMPTY_NAV_STATE)).toBe(false);
  });
  it("S1 leaves the journey, S2-S5 go one back", () => {
    expect(previousStep(1)).toBeNull();
    expect(previousStep(2)).toBe(1);
    expect(previousStep(5)).toBe(4);
  });
});
