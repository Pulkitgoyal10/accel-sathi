import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseCatalogue, type Product } from "@/domain/catalogue";
import { evaluate, type BusinessProfile, type EvaluationContext } from "@/domain/eligibility";
import { RULE_REGISTRY, ELIGIBILITY_RULES, kycDecision, getRule } from "@/domain/rules";
import { evaluateKyc, type SpecimenApplicantRecord } from "@/domain/kyc";
import type { GstinRegistryRecord, UdyamRegistryRecord } from "@/server/data";
import kycExtracted from "../../src/server/data/kyc_extracted.json";
import gstinRegistry from "../../src/server/data/gstin_registry.json";
import udyamRegistry from "../../src/server/data/udyam_registry.json";

const catalogue: Product[] = parseCatalogue(
  JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../src/server/data/catalogue.json"), "utf8"))
);
const base: Product = catalogue[0];
const okProfile: BusinessProfile = {
  cityTier: base.availableCityTiers[0],
  employeeCount: 50,
  numSites: 10,
  hasGstin: true,
  gstinStatus: "Active",
};

function reasonFor(product: Product, profile: BusinessProfile, ruleId: string, ctx?: EvaluationContext) {
  return evaluate(product, profile, ctx).reasons.find((r) => r.ruleId === ruleId);
}

describe("domain/rules: registry shape", () => {
  it("has unique IDs, versions, titles and basis text on every entry", () => {
    const ids = RULE_REGISTRY.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of RULE_REGISTRY) {
      expect(r.version).toBe("1.0.0");
      expect(r.title.length).toBeGreaterThan(0);
      expect(r.checks.length).toBeGreaterThan(0);
      expect(r.basis.length).toBeGreaterThan(0);
    }
  });

  it("registers the six eligibility rules and the seven KYC rules", () => {
    expect(ELIGIBILITY_RULES.map((r) => r.id)).toEqual(["R_TIER", "R_EMP", "R_SITES", "R_GSTIN", "R_DEP", "R_TERM"]);
    expect(RULE_REGISTRY.filter((r) => r.kind === "kyc")).toHaveLength(7);
    expect(getRule("R_GSTIN")?.kind).toBe("eligibility");
    expect(getRule("NOPE")).toBeUndefined();
  });
});

describe("domain/rules: eligibility decisions per rule", () => {
  it("R_TIER: eligible in a supported tier, excluded outside it", () => {
    expect(reasonFor(base, okProfile, "R_TIER")).toMatchObject({ decision: "eligible", passed: true, ruleVersion: "1.0.0" });
    expect(reasonFor(base, { ...okProfile, cityTier: 99 }, "R_TIER")).toMatchObject({ decision: "excluded", passed: false });
  });

  it("R_EMP: eligible at the minimum, excluded below it", () => {
    const p: Product = { ...base, minEmployees: 5 };
    expect(reasonFor(p, { ...okProfile, employeeCount: 5 }, "R_EMP")?.decision).toBe("eligible");
    expect(reasonFor(p, { ...okProfile, employeeCount: 4 }, "R_EMP")?.decision).toBe("excluded");
  });

  it("R_SITES: eligible at the minimum, excluded below it", () => {
    const p: Product = { ...base, minSites: 3 };
    expect(reasonFor(p, { ...okProfile, numSites: 3 }, "R_SITES")?.decision).toBe("eligible");
    expect(reasonFor(p, { ...okProfile, numSites: 2 }, "R_SITES")?.decision).toBe("excluded");
  });

  it("R_GSTIN: eligible with an active GSTIN, excluded without one", () => {
    const p: Product = { ...base, requiresGstin: true };
    expect(reasonFor(p, okProfile, "R_GSTIN")).toMatchObject({ decision: "eligible", code: "GSTIN_ACTIVE" });
    expect(reasonFor(p, { ...okProfile, hasGstin: false, gstinStatus: null }, "R_GSTIN")).toMatchObject({
      decision: "excluded",
      code: "GSTIN_REQUIRED",
    });
  });

  it("R_DEP: eligible when the prerequisite is in the bundle, excluded when it is not", () => {
    const p: Product = { ...base, requiresOneOf: ["P01"] };
    expect(reasonFor(p, okProfile, "R_DEP", { bundleProductIds: ["P01"] })?.decision).toBe("eligible");
    expect(reasonFor(p, okProfile, "R_DEP", { bundleProductIds: [] })?.decision).toBe("excluded");
  });

  it("R_TERM: always eligible (informational)", () => {
    expect(reasonFor(base, okProfile, "R_TERM")).toMatchObject({ decision: "eligible", passed: true });
  });

  it("decision always agrees with passed", () => {
    for (const p of catalogue) {
      for (const r of evaluate(p, { cityTier: 1, employeeCount: 1, numSites: 1, hasGstin: false }, { bundleProductIds: [] }).reasons) {
        expect(r.decision).toBe(r.passed ? "eligible" : "excluded");
      }
    }
  });
});

describe("domain/rules: registry and emitted IDs agree", () => {
  it("every eligibility ruleId emitted exists in the registry and every registry entry is emitted at least once", () => {
    const profiles: BusinessProfile[] = [
      { cityTier: 1, employeeCount: 1, numSites: 1, hasGstin: false },
      { cityTier: 2, employeeCount: 100, numSites: 20, hasGstin: true, gstinStatus: "Active" },
      { cityTier: 1, employeeCount: 30, numSites: 5, hasGstin: true, gstinStatus: "Cancelled" },
    ];
    const emitted = new Set<string>();
    for (const p of catalogue) {
      for (const profile of profiles) {
        for (const ctx of [undefined, { bundleProductIds: ["P01"] }, { bundleProductIds: [] }]) {
          for (const r of evaluate(p, profile, ctx).reasons) emitted.add(r.ruleId);
        }
      }
    }
    const registryIds = new Set(RULE_REGISTRY.map((r) => r.id));
    for (const id of emitted) expect(registryIds.has(id)).toBe(true);
    for (const r of ELIGIBILITY_RULES) expect(emitted.has(r.id)).toBe(true);
  });
});

describe("domain/rules: KYC rule IDs and needs_review", () => {
  const typed = kycExtracted as unknown as Record<string, SpecimenApplicantRecord>;
  const gMap = new Map((gstinRegistry as unknown as GstinRegistryRecord[]).map((g) => [g.gstin, g]));
  const uMap = new Map((udyamRegistry as unknown as UdyamRegistryRecord[]).map((u) => [u.udyamNumber, u]));
  const helpers = { lookupGstin: (g: string) => gMap.get(g) ?? null, lookupUdyam: (u: string) => uMap.get(u) ?? null };

  const results = Object.values(typed).flatMap((rec) => [
    evaluateKyc(rec.documents, helpers, { bundleNeedsUdyam: true }),
    evaluateKyc(rec.documents, helpers, { bundleNeedsUdyam: false }),
  ]);

  // No shipped specimen has a pincode mismatch, so build one: a specimen with both
  // a GST certificate and a fresh address proof, with the address pincode changed.
  const mismatchSource = Object.values(typed).find(
    (rec) => rec.documents.gst_certificate?.present && rec.documents.address_proof?.present
  );
  if (mismatchSource) {
    const docs = structuredClone(mismatchSource.documents);
    docs.address_proof!.fields.pincode.value = "000000";
    docs.address_proof!.fields.billDate.value = "2026-07-01";
    results.push(evaluateKyc(docs, helpers));
  }

  it("every KYC ruleId emitted exists in the registry, and every KYC entry is emitted by some specimen", () => {
    const emitted = new Set<string>();
    for (const res of results) {
      for (const c of res.documentChecks) emitted.add(c.ruleId);
      for (const a of res.auditEntries) emitted.add(a.ruleId);
    }
    const kycIds = RULE_REGISTRY.filter((r) => r.kind === "kyc").map((r) => r.id);
    for (const id of emitted) expect(kycIds).toContain(id);
    for (const id of kycIds) expect(emitted.has(id)).toBe(true);
  });

  it("a name mismatch specimen yields a needs_review decision", () => {
    const review = results.filter((r) => r.statusPill === "Human review");
    expect(review.length).toBeGreaterThan(0);
    expect(kycDecision(review[0].statusPill)).toBe("needs_review");
  });

  it("maps status pills to decisions", () => {
    expect(kycDecision("Valid")).toBe("eligible");
    expect(kycDecision("Needs confirmation")).toBe("needs_review");
    expect(kycDecision("Failed")).toBe("excluded");
    expect(kycDecision("Incomplete")).toBe("excluded");
  });
});
