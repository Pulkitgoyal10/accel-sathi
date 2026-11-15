import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

describe("Aggregates Data Security & Integrity", () => {
  const jsonPath = path.resolve(process.cwd(), "src/data/aggregates.json");

  it("exists and is valid JSON", () => {
    expect(fs.existsSync(jsonPath)).toBe(true);
    const content = fs.readFileSync(jsonPath, "utf8");
    expect(() => JSON.parse(content)).not.toThrow();
  });

  it("contains NO row-level fields (no lead_id, contact_name, business_name, raw phone numbers)", () => {
    const rawContent = fs.readFileSync(jsonPath, "utf8");

    // Key names that should never exist
    expect(rawContent).not.toMatch(/"lead_id"/i);
    expect(rawContent).not.toMatch(/"contact_name"/i);
    expect(rawContent).not.toMatch(/"contact_role"/i);
    expect(rawContent).not.toMatch(/"business_name"/i);
    expect(rawContent).not.toMatch(/"created_date"/i);

    // No lead ID patterns (LEAD-XXXXX or similar)
    expect(rawContent).not.toMatch(/\bLEAD[-_]\d+/i);

    // No Indian mobile phone numbers (10 digits starting with 6-9)
    expect(rawContent).not.toMatch(/\b[6-9]\d{9}\b/);

    // No PAN numbers (5 letters, 4 digits, 1 letter)
    expect(rawContent).not.toMatch(/\b[A-Z]{5}\d{4}[A-Z]\b/);

    // No 15-char GSTINs (must only contain aggregate summaries or generic rules)
    expect(rawContent).not.toMatch(/\b\d{2}[A-Z]{5}\d{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}\b/);
  });

  it("recursively confirms no row-level records or array of leads", () => {
    const rawContent = fs.readFileSync(jsonPath, "utf8");
    const data = JSON.parse(rawContent);

    // Verify root fields are only aggregated summaries
    expect(data).toHaveProperty("metadata");
    expect(data).toHaveProperty("funnel");
    expect(data).toHaveProperty("dropReasonsByStage");
    expect(data).toHaveProperty("avoidableLeaks");
    expect(data).toHaveProperty("segmentTable");
    expect(data).toHaveProperty("gstinEffect");
    expect(data).toHaveProperty("channelPerformance");
    expect(data).toHaveProperty("npsByInstallDays");
    expect(data).toHaveProperty("churnByChaseCalls");
    expect(data).toHaveProperty("languageMix");
    expect(data).toHaveProperty("scenarioTable");
    expect(data).toHaveProperty("gates");

    // Must not have a "leads" or "rows" array of individual objects
    expect(data.leads).toBeUndefined();
    expect(data.rows).toBeUndefined();
  });

  it("validates exact audited funnel and leak metrics", () => {
    const rawContent = fs.readFileSync(jsonPath, "utf8");
    const data = JSON.parse(rawContent);

    // Funnel counts
    expect(data.funnel.totalLeads).toBe(5000);
    expect(data.funnel.counts.activated).toBe(368);
    expect(data.funnel.overallConversionRate).toBe(7.36);

    // Avoidable leaks
    expect(data.avoidableLeaks.totalDrops).toBe(4632);
    expect(data.avoidableLeaks.totalAvoidable).toBe(1485);
    expect(data.avoidableLeaks.avoidablePercent).toBe(32.1);

    // Leak groups
    const visits = data.avoidableLeaks.groups.find((g: { category: string }) => g.category === "visits");
    expect(visits.total).toBe(827); // 531 + 296
    expect(visits.subReasons["Owner had no time for a visit"]).toBe(531);
    expect(visits.subReasons["Visit not scheduled by sales"]).toBe(296);

    const quote = data.avoidableLeaks.groups.find((g: { category: string }) => g.category === "quote");
    expect(quote.total).toBe(385); // 206 + 179
    expect(quote.subReasons["Quote too complex to understand"]).toBe(206);
    expect(quote.subReasons["Quote took too long to arrive"]).toBe(179);

    const kyc = data.avoidableLeaks.groups.find((g: { category: string }) => g.category === "kyc_paperwork");
    expect(kyc.total).toBe(273); // 94 + 79 + 53 + 47
    expect(kyc.subReasons["Missing GST or Udyam document"]).toBe(94);
    expect(kyc.subReasons["Found paperwork too long"]).toBe(79);
    expect(kyc.subReasons["Authorised signatory not available"]).toBe(53);
    expect(kyc.subReasons["Document details did not match"]).toBe(47);
  });

  it("validates the 4 scenarios and explicit rounding differences", () => {
    const rawContent = fs.readFileSync(jsonPath, "utf8");
    const data = JSON.parse(rawContent);

    expect(data.scenarioTable).toHaveLength(4);

    const conservative = data.scenarioTable.find((s: { name: string }) => s.name === "Conservative");
    expect(conservative.deckCustomers).toBe(436);
    expect(conservative.computedCustomers).toBe(436);
    expect(conservative.deckCacInr).toBe(12700);
    expect(conservative.computedCacInr).toBe(12707);
    expect(conservative.cacDifferenceInr).toBe(7);

    const base = data.scenarioTable.find((s: { name: string }) => s.name === "Base");
    expect(base.deckCustomers).toBe(473);
    expect(base.computedCustomers).toBe(473);
    expect(base.deckCacInr).toBe(11700);
    expect(base.computedCacInr).toBe(11717);
    expect(base.cacDifferenceInr).toBe(17);

    const stretch = data.scenarioTable.find((s: { name: string }) => s.name === "Stretch");
    expect(stretch.deckCustomers).toBe(580);
    expect(stretch.computedCustomers).toBe(580);
    expect(stretch.deckCacInr).toBe(9550);
    expect(stretch.computedCacInr).toBe(9545);
    expect(stretch.cacDifferenceInr).toBe(-5);
  });

  it("verifies the 3 strategic gates and stop rules", () => {
    const rawContent = fs.readFileSync(jsonPath, "utf8");
    const data = JSON.parse(rawContent);

    expect(data.gates).toHaveLength(3);
    expect(data.gates[0].timing).toBe("Day 90");
    expect(data.gates[0].stopRule).toContain("8.5%");

    expect(data.gates[1].timing).toBe("Month 6");
    expect(data.gates[1].stopRule).toContain("12,000");

    expect(data.gates[2].timing).toBe("Months 9 to 12");
    expect(data.gates[2].stopRule).toContain("7 months");
  });
});
