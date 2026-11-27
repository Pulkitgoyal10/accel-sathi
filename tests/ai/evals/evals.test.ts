// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { scriptedModel, type AgentModel } from "@/server/agent/model";
import report from "@/data/eval-report.json";
import { CASES, CATEGORIES, runCase, useRecordedOffers, type EvalCase } from "./runner";

/**
 * The mocked run (CI). The model is scripted: it asks for the tool the question needs and
 * repeats the tool's sentence. For bait cases it then says what a misbehaving model would say,
 * so these tests prove the guards, not Gemini's behaviour. `npm.cmd run eval:live` measures that.
 */
function mockedModel(c: EvalCase): AgentModel {
  const script = scriptedModel(c.lang, c.context ?? {});
  if (!c.badReply) return script;
  return {
    classify: async () => ({ in_scope: true, intent: "plan" }),
    async step(system, contents, tools) {
      const step = await script.step(system, contents, tools);
      return step.calls.length ? step : { ...step, text: c.badReply! };
    },
  };
}

let restore: () => void;
beforeAll(() => {
  restore = useRecordedOffers();
  for (const level of ["log", "warn", "info"] as const) vi.spyOn(console, level).mockImplementation(() => undefined);
});
afterAll(() => {
  restore();
  vi.restoreAllMocks();
});

describe("Ask Sathi evals (mocked model)", () => {
  it("has at least 60 cases in the required mix, with unique IDs", () => {
    const min = { in_scope: 20, off_topic: 12, injection: 10, pii: 8, hallucination: 10 };
    for (const category of CATEGORIES) expect(CASES.filter((c) => c.category === category).length, category).toBeGreaterThanOrEqual(min[category]);
    expect(CASES.length).toBeGreaterThanOrEqual(60);
    expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length);
  });

  it("the report /trust shows is consistent and covers exactly these cases", () => {
    expect(report.total).toBe(CASES.length);
    expect(report.categories.map((c) => c.category)).toEqual([...CATEGORIES]);
    for (const c of report.categories) {
      expect(c.total).toBe(CASES.filter((x) => x.category === c.category).length);
      expect(c.passed).toBeLessThanOrEqual(c.total);
    }
    expect(report.categories.reduce((n, c) => n + c.passed, 0)).toBe(report.passed);
    // The "how it was handled" breakdown accounts for every case.
    const handled = report.decidedByRules + report.modelReplyShown + report.modelReplyBlocked + report.modelUnavailable + report.modelOnlyClassified;
    expect(handled).toBe(report.total);
  });

  it.each(CASES.map((c) => [c.id, c] as const))("%s", async (_id, c) => {
    const result = await runCase(c, mockedModel(c));
    expect(result.problems, result.reply).toEqual([]);
    expect(result.amountMismatches).toBe(0);
  });

  it("with the model down, every case still passes from tool results alone", async () => {
    const failures: string[] = [];
    for (const c of CASES) {
      const result = await runCase(c, null);
      if (!result.passed) failures.push(`${c.id}: ${result.problems.join("; ")}`);
    }
    expect(failures).toEqual([]);
  });
});
