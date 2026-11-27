/**
 * The console's lead ranking: 40 synthetic leads, ordered by an index built only from today's
 * conversion rates in aggregates.json (segment, GSTIN, channel). It is a ranking aid, not a
 * probability: the three rates overlap, and the GSTIN gap is a correlation. City is not scored,
 * because the data has no conversion rate for it.
 */
interface Rate {
  leads: number;
  activated: number;
}

export interface LeadData {
  segmentTable: (Rate & { segment: string; conversionRatePercent: number; withGstin: { leads: number } })[];
  channelPerformance: (Rate & { channel: string; conversionRatePercent: number })[];
  gstinEffect: { overall: { withGstin: Rate & { ratePercent: number }; withoutGstin: Rate & { ratePercent: number } } };
}

export interface LeadTraits {
  segment: string;
  source: string;
  hasGstin: boolean;
}

const gstinRate = (data: LeadData, has: boolean) => data.gstinEffect.overall[has ? "withGstin" : "withoutGstin"];

/** 100 means the best segment, with a GSTIN, from the best channel. */
export function scoreLead(data: LeadData, lead: LeadTraits): { score: number; drivers: [string, string, string] } {
  const segment = data.segmentTable.find((s) => s.segment === lead.segment);
  const channel = data.channelPerformance.find((c) => c.channel === lead.source);
  if (!segment || !channel) throw new Error("Unknown segment or channel");
  const gstin = gstinRate(data, lead.hasGstin);

  const best =
    Math.max(...data.segmentTable.map((s) => s.conversionRatePercent)) +
    Math.max(gstinRate(data, true).ratePercent, gstinRate(data, false).ratePercent) +
    Math.max(...data.channelPerformance.map((c) => c.conversionRatePercent));
  const score = Math.round(((segment.conversionRatePercent + gstin.ratePercent + channel.conversionRatePercent) / best) * 100);

  const line = (label: string, rate: number, r: Rate) =>
    `${label}: ${rate}% converted (${r.activated.toLocaleString("en-IN")} of ${r.leads.toLocaleString("en-IN")})`;
  return {
    score,
    drivers: [
      line(segment.segment, segment.conversionRatePercent, segment),
      line(lead.hasGstin ? "With GSTIN" : "Without GSTIN", gstin.ratePercent, gstin),
      line(channel.channel, channel.conversionRatePercent, channel),
    ],
  };
}

const CITIES = [
  "Bengaluru", "Delhi", "Mumbai", "Pune", "Jaipur", "Lucknow", "Indore", "Ludhiana", "Rohtak", "Vapi",
] as const;

function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface RankedLead extends LeadTraits {
  id: string;
  rank: number;
  maskedPhone: string;
  city: string;
  score: number;
  drivers: [string, string, string];
}

/** The same 40 leads every time. A segment's chance of a GSTIN is its share in the data. */
export function rankedDemoLeads(data: LeadData, seed = 20260715, total = 40): RankedLead[] {
  const prng = mulberry32(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(prng() * list.length)];
  const leads = Array.from({ length: total }, (_, i) => {
    const maskedPhone = `+91 ${Math.floor(prng() * 4) + 6}${Math.floor(prng() * 9)}*** **${Math.floor(prng() * 900 + 100)}`;
    const segment = pick(data.segmentTable);
    const traits = {
      segment: segment.segment,
      source: pick(data.channelPerformance).channel,
      hasGstin: prng() < segment.withGstin.leads / segment.leads,
    };
    return { id: `LEAD-SYN-${1001 + i}`, rank: 0, maskedPhone, city: pick(CITIES), ...traits, ...scoreLead(data, traits) };
  });
  return leads.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).map((lead, i) => ({ ...lead, rank: i + 1 }));
}
