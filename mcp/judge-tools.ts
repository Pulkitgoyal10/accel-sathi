/**
 * mcp/judge-tools.ts
 * Plain functions behind the read-only judge MCP server (mcp/judge-server.ts).
 * Everything here reads the rule registry, the catalogue file or aggregates.json.
 * No network, no AI, no personal data: profile inputs are synthetic numbers and enums only.
 */

import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { parseCatalogue, type Product } from "../src/domain/catalogue";
import { buildBundle, type BundleResult } from "../src/domain/bundle";
import { RULE_REGISTRY, getRule, type RuleEntry } from "../src/domain/rules";
import aggregates from "../src/data/aggregates.json";

const ROOT = path.resolve(__dirname, "..");

/** Patterns that must never be accepted as input (same shapes the AI scrubber removes). */
const FORBIDDEN_PATTERNS: { name: string; re: RegExp }[] = [
  { name: "GSTIN", re: /\d{2}[\s-]?[A-Za-z]{5}[\s-]?\d{4}[\s-]?[A-Za-z][\s-]?[0-9A-Za-z][\s-]?[Zz][\s-]?[0-9A-Za-z]/ },
  { name: "PAN", re: /(?<![A-Za-z0-9])[A-Za-z]{5}\d{4}[A-Za-z](?![A-Za-z0-9])/ },
  { name: "phone", re: /(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{9}(?!\d)/ },
  { name: "long digit run", re: /\d{9,}/ },
];

export class JudgeToolError extends Error {}

/** Throws if any string anywhere in the input looks like a GSTIN, PAN, phone or long ID. */
export function assertNoIdentifiers(input: unknown): void {
  const strings: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") strings.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        strings.push(k);
        walk(x);
      }
    }
  };
  walk(input);
  for (const s of strings) {
    for (const p of FORBIDDEN_PATTERNS) {
      if (p.re.test(s)) throw new JudgeToolError(`Input rejected: looks like a ${p.name}. Use synthetic values only.`);
    }
  }
}

/** Synthetic profile: numbers, booleans and enums only. No free text, no identifiers. */
export const SyntheticProfileSchema = z
  .object({
    cityTier: z.union([z.literal(1), z.literal(2)]),
    employeeCount: z.number().int().min(1).max(500),
    numSites: z.number().int().min(1).max(50),
    hasGstin: z.boolean(),
    gstinStatus: z.enum(["Active", "Cancelled", "Suspended", "NotFound"]).nullable(),
    segment: z.enum(["micro", "prof", "multi", "mfg"]),
  })
  .strict();

export type SyntheticProfile = z.infer<typeof SyntheticProfileSchema>;

let catalogueCache: Product[] | null = null;
export function loadCatalogue(): Product[] {
  if (!catalogueCache) {
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "src/server/data/catalogue.json"), "utf8"));
    catalogueCache = parseCatalogue(raw);
  }
  return catalogueCache;
}

export type PublicRule = Omit<RuleEntry, "run">;

function toPublic(rule: RuleEntry): PublicRule {
  const { run: _run, ...rest } = rule;
  return rest;
}

export function listRules(): PublicRule[] {
  return RULE_REGISTRY.map(toPublic);
}

export function explainRule(id: string): PublicRule {
  assertNoIdentifiers(id);
  const rule = getRule(id);
  if (!rule) throw new JudgeToolError(`Unknown rule id. Known ids: ${RULE_REGISTRY.map((r) => r.id).join(", ")}`);
  return toPublic(rule);
}

export function buildQuote(profileInput: unknown, categoriesInput: unknown): BundleResult {
  assertNoIdentifiers(profileInput);
  assertNoIdentifiers(categoriesInput);
  const parsed = SyntheticProfileSchema.safeParse(profileInput);
  if (!parsed.success) {
    throw new JudgeToolError(`Invalid profile: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
  }
  const categories = z.array(z.string().min(1).max(40)).max(10).safeParse(categoriesInput);
  if (!categories.success) throw new JudgeToolError("Invalid categories: expected up to 10 short category names.");
  const catalogue = loadCatalogue();
  const known = new Set(catalogue.map((p) => p.category));
  const unknown = categories.data.filter((c) => !known.has(c));
  if (unknown.length > 0) {
    throw new JudgeToolError(`Unknown categories: ${unknown.join(", ")}. Known: ${[...known].join(", ")}`);
  }
  // Popularity is left empty: this tool never touches the live feed.
  return buildBundle(parsed.data, { categories: categories.data }, { catalogue });
}

export function leakData() {
  return {
    note: "From scripts/build-aggregates.ts over the 5,000-lead audit (offline aggregate).",
    metadata: aggregates.metadata,
    funnel: aggregates.funnel,
    avoidableLeaks: aggregates.avoidableLeaks,
  };
}

/** Section 1 ("Snapshot") of the status-of-record file, as text. */
export function projectStatus(): string {
  const text = fs.readFileSync(path.join(ROOT, "plan/2_SOLUTION_BUILT_AND_VALIDATED.md"), "utf8");
  const start = text.indexOf("## 1. Snapshot");
  if (start < 0) throw new JudgeToolError("Status file has no Snapshot section.");
  const next = text.indexOf("\n## 2.", start);
  return text.slice(start, next < 0 ? undefined : next).trim();
}
