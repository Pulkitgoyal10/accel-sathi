/** Every distribution comes from src/data/aggregates.json. Nothing here is hand-typed. */
import agg from "../../src/data/aggregates.json";

export type SegCode = "micro" | "prof" | "multi" | "mfg";
export type Lang = "en" | "hi" | "pa";

const SEGMENT_CODE: Record<string, SegCode> = {
  "Micro retail & services": "micro",
  "Professional offices": "prof",
  "Small multi-site businesses": "multi",
  "Small manufacturers": "mfg",
};

export const segmentShares: ReadonlyArray<readonly [SegCode, number]> = agg.segmentTable.map((s) => {
  const code = SEGMENT_CODE[s.segment];
  if (!code) throw new Error(`Unknown segment in aggregates.json: ${s.segment}`);
  return [code, s.leads] as const;
});

/** Share of leads that have a GSTIN, per segment (withGstin.leads / leads). */
export const gstinShare: Record<SegCode, number> = Object.fromEntries(
  agg.segmentTable.map((s) => [SEGMENT_CODE[s.segment], s.withGstin.leads / s.leads])
) as Record<SegCode, number>;

/** Supported UI languages. Hindi and English map directly; Punjabi too; the rest map to English (noted). */
const LANG_CODE: Record<string, Lang> = { Hindi: "hi", English: "en", Punjabi: "pa" };
export const languageShares: ReadonlyArray<readonly [Lang, number]> = (() => {
  const acc: Record<Lang, number> = { en: 0, hi: 0, pa: 0 };
  for (const l of agg.languageMix) acc[LANG_CODE[l.language] ?? "en"] += l.sharePercent;
  return (Object.keys(acc) as Lang[]).map((k) => [k, acc[k]] as const);
})();
export const LANGUAGE_NOTE =
  "Languages the UI does not support (Marathi, Kannada, Gujarati, Telugu, Tamil, Bengali, Malayalam) map to English.";

export const stepRatesBaseline: readonly number[] = agg.funnel.stepRates
  ? [
      agg.funnel.stepRates.leadToContact,
      agg.funnel.stepRates.contactToNeeds,
      agg.funnel.stepRates.needsToQuote,
      agg.funnel.stepRates.quoteToKyc,
      agg.funnel.stepRates.kycToActive,
    ]
  : [];

const conservative = agg.scenarioTable.find((s) => s.name === "Conservative");
if (!conservative) throw new Error("aggregates.json has no Conservative scenario");
export const stepRatesConservative: readonly number[] = conservative.rates;

/** Install-duration bands with their activated counts as weights (days ranges are the band labels). */
export const installBands: ReadonlyArray<{ band: string; min: number; max: number; weight: number }> =
  agg.npsByInstallDays.map((b) => {
    const range: Record<string, [number, number]> = {
      "Under 8 days": [3, 7],
      "8 to 14 days": [8, 14],
      "15 to 21 days": [15, 21],
      "Over 21 days": [22, 35],
    };
    const r = range[b.band];
    if (!r) throw new Error(`Unknown install band: ${b.band}`);
    return { band: b.band, min: r[0], max: r[1], weight: b.activatedCount };
  });

/** Cancellation reasons: the post-quote drop stages, weighted by their drop counts. */
export const cancelReasons: ReadonlyArray<readonly [string, number]> = (() => {
  const stages = agg.dropReasonsByStage as Record<string, Record<string, number>>;
  return [...Object.entries(stages["Quote accepted"]), ...Object.entries(stages["KYC complete"])];
})();

export const aggregates = agg;
