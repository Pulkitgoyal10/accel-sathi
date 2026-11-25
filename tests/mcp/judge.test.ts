import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { ESLint } from "eslint";
import { RULE_REGISTRY } from "@/domain/rules";
import aggregates from "@/data/aggregates.json";
import {
  JudgeToolError,
  buildQuote,
  explainRule,
  leakData,
  listRules,
  projectStatus,
} from "../../mcp/judge-tools";

const MICRO = { cityTier: 2, employeeCount: 5, numSites: 1, hasGstin: false, gstinStatus: null, segment: "micro" } as const;
const PROF = { cityTier: 2, employeeCount: 5, numSites: 1, hasGstin: true, gstinStatus: "Active", segment: "prof" } as const;

describe("judge MCP tools", () => {
  it("list_rules returns the whole registry without functions", () => {
    const rules = listRules();
    expect(rules.map((r) => r.id)).toEqual(RULE_REGISTRY.map((r) => r.id));
    expect(rules.every((r) => !("run" in r))).toBe(true);
    expect(() => JSON.stringify(rules)).not.toThrow();
  });

  it("explain_rule returns one entry and rejects unknown ids", () => {
    expect(explainRule("R_GSTIN").id).toBe("R_GSTIN");
    expect(() => explainRule("R_NOPE")).toThrow(JudgeToolError);
  });

  it("build_quote returns a ranked bundle with a breakdown", () => {
    const b = buildQuote(MICRO, ["Connectivity"]);
    expect(b.items.length).toBeGreaterThan(0);
    expect(b.ranking && Object.keys(b.ranking).length).toBeGreaterThan(0);
    const first = Object.values(b.ranking!)[0][0];
    expect(first.breakdown.price).toBeDefined();
  });

  it("build_quote differs for a GSTIN holder (decided by rules, not hard-coded)", () => {
    const a = buildQuote(MICRO, ["Connectivity"]).items.map((i) => i.productId).sort();
    const b = buildQuote(PROF, ["Connectivity"]).items.map((i) => i.productId).sort();
    expect(a).not.toEqual(b);
  });

  it("build_quote rejects a GSTIN, phone and PAN anywhere in the input", () => {
    expect(() => buildQuote({ ...MICRO, gstinStatus: "27ABCDE1234F1Z5" }, ["Connectivity"])).toThrow(/GSTIN/);
    expect(() => buildQuote(MICRO, ["9876543210"])).toThrow(/phone|digit/);
    expect(() => buildQuote(MICRO, ["ABCDE1234F"])).toThrow(/PAN/);
    expect(() => buildQuote({ ...MICRO, tradeName: "27ABCDE1234F1Z5" }, ["Connectivity"])).toThrow(JudgeToolError);
  });

  it("build_quote rejects extra fields, bad values and unknown categories", () => {
    expect(() => buildQuote({ ...MICRO, city: "Demo" }, ["Connectivity"])).toThrow(/Invalid profile/);
    expect(() => buildQuote({ ...MICRO, cityTier: 3 }, ["Connectivity"])).toThrow(/Invalid profile/);
    expect(() => buildQuote(MICRO, ["Nope"])).toThrow(/Unknown categories/);
  });

  it("leak_data matches aggregates.json", () => {
    const d = leakData();
    expect(d.funnel).toEqual(aggregates.funnel);
    expect(d.avoidableLeaks).toEqual(aggregates.avoidableLeaks);
  });

  it("project_status returns section 1 only", () => {
    const s = projectStatus();
    expect(s.startsWith("## 1. Snapshot")).toBe(true);
    expect(s).not.toContain("## 2. ");
  });
});

// Starting an ESLint engine cold takes 4-7 s under full-suite load; the 5 s default flaked.
describe("judge MCP boundary", { timeout: 30_000 }, () => {
  it("src/domain cannot import from mcp/", async () => {
    const eslint = new ESLint();
    const [result] = await eslint.lintText(
      `import { listRules } from "../../mcp/judge-tools";\nexport const x = listRules;\n`,
      { filePath: "src/domain/__probe.ts" }
    );
    expect(result.messages.some((m) => m.severity === 2)).toBe(true);
  });

  it("no file in src/ imports mcp/ or the MCP SDK", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name)) {
          const text = fs.readFileSync(p, "utf8");
          if (/from\s+["'][^"']*\/mcp\/|@modelcontextprotocol/.test(text)) offenders.push(p);
        }
      }
    };
    walk(path.resolve(__dirname, "../../src"));
    expect(offenders).toEqual([]);
  });
});
