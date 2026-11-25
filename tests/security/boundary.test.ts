import { describe, it, expect } from "vitest";
import { ESLint } from "eslint";

const PROBE = "src/domain/__probe.ts";

async function lint(code: string, filePath = PROBE) {
  const eslint = new ESLint();
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.filter((m) => m.severity === 2);
}

describe("domain import boundary (ESLint)", () => {
  it("allows a clean pure module", async () => {
    const errors = await lint(`import type { Product } from "./catalogue";\nexport const f = (p: Product): string => p.productId;\n`);
    expect(errors).toEqual([]);
  });

  it("rejects an @google/genai import", async () => {
    const errors = await lint(`import { GoogleGenAI } from "@google/genai";\nexport const x = GoogleGenAI;\n`);
    expect(errors.some((e) => e.ruleId === "no-restricted-imports")).toBe(true);
  });

  it("rejects process.env", async () => {
    const errors = await lint(`export const x = process.env.DEMO_TODAY;\n`);
    expect(errors.some((e) => e.ruleId === "no-restricted-syntax")).toBe(true);
  });

  it.each([
    ["@upstash/redis"],
    ["stripe"],
    ["@modelcontextprotocol/sdk"],
    ["next/server"],
    ["react"],
    ["server-only"],
    ["@/server/data"],
    ["../server/data"],
    ["node:fs"],
    ["fs"],
    ["drizzle-orm"],
    ["drizzle-orm/pg-core"],
    ["@neondatabase/serverless"],
    ["@electric-sql/pglite"],
    ["mongodb"],
    ["better-auth"],
    ["better-auth/client"],
    ["@/server/db/schema"],
    ["../server/db/client"],
    ["../../server/db/schema"],
  ])("rejects an import of %s", async (mod) => {
    const errors = await lint(`import * as m from "${mod}";\nexport const x = m;\n`);
    expect(errors.some((e) => e.ruleId === "no-restricted-imports")).toBe(true);
  });

  it("does not apply the boundary outside src/domain", async () => {
    const errors = await lint(`import { NextResponse } from "next/server";\nexport const x = NextResponse;\n`, "src/server/__probe.ts");
    expect(errors.filter((e) => e.ruleId === "no-restricted-imports")).toEqual([]);
  });

  it("the real src/domain files pass the boundary", async () => {
    const eslint = new ESLint();
    const results = await eslint.lintFiles(["src/domain/**/*.ts"]);
    const bad = results.flatMap((r) =>
      r.messages
        .filter((m) => m.ruleId === "no-restricted-imports" || m.ruleId === "no-restricted-syntax")
        .map((m) => `${r.filePath}: ${m.message}`)
    );
    expect(bad).toEqual([]);
  });
}, 60_000);
