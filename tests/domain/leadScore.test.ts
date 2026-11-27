/** The console's lead ranking may only use names and rates that are in aggregates.json. */
import { describe, it, expect } from "vitest";
import aggregates from "../../src/data/aggregates.json";
import { rankedDemoLeads, scoreLead } from "../../src/domain/leadScore";

const leads = rankedDemoLeads(aggregates);

describe("leadScore", () => {
  it("uses only the data's segments and channels, with their published rates and counts", () => {
    expect(leads).toHaveLength(40);
    for (const lead of leads) {
      const segment = aggregates.segmentTable.find((s) => s.segment === lead.segment)!;
      const channel = aggregates.channelPerformance.find((c) => c.channel === lead.source)!;
      const gstin = aggregates.gstinEffect.overall[lead.hasGstin ? "withGstin" : "withoutGstin"];
      expect(lead.drivers[0]).toContain(`${segment.segment}: ${segment.conversionRatePercent}%`);
      expect(lead.drivers[1]).toContain(`${gstin.ratePercent}%`);
      expect(lead.drivers[2]).toContain(`${channel.channel}: ${channel.conversionRatePercent}%`);
    }
  });

  it("gives 100 only to the best combination, and ranks a weaker channel lower", () => {
    const best = { segment: "Small manufacturers", source: "Referral", hasGstin: true };
    expect(scoreLead(aggregates, best).score).toBe(100);
    expect(scoreLead(aggregates, { ...best, source: "WhatsApp campaign" }).drivers[2]).toContain("2.8%");
    expect(scoreLead(aggregates, { ...best, source: "WhatsApp campaign" }).score).toBeLessThan(scoreLead(aggregates, { ...best, source: "Field sales" }).score);
    expect(scoreLead(aggregates, { ...best, hasGstin: false }).score).toBeLessThan(100);
  });

  it("is the same list every time, ordered by score", () => {
    expect(rankedDemoLeads(aggregates)).toEqual(leads);
    expect(leads.map((l) => l.rank)).toEqual(leads.map((_, i) => i + 1));
    for (let i = 1; i < leads.length; i++) expect(leads[i].score).toBeLessThanOrEqual(leads[i - 1].score);
  });
});
