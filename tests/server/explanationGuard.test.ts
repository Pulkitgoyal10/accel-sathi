// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGenerateContent = vi.fn();
vi.mock("@google/genai", () => ({
  GoogleGenAI: class MockGoogleGenAI {
    models = { generateContent: mockGenerateContent };
  },
}));

import {
  checkExplanation,
  findRupeeAmounts,
  allowedRupeeAmounts,
  GUARD_MAX_CHARS,
} from "@/server/explanationGuard";
import {
  explainRecommendation,
  getTemplateExplanation,
  resetDailyUsageForTesting,
  type StructuredSummaryForExplanation,
} from "@/server/ai";
import { logSafe } from "@/server/logSafe";
import { buildBundle } from "@/domain/bundle";
import { quote } from "@/domain/quote";
import { computeTrackerTimeline } from "@/domain/tracker";
import { getCatalogue } from "@/server/data";
import type { BusinessProfile } from "@/domain/eligibility";

const LANGS = ["en", "hi", "pa"] as const;

/** Same mapping as /api/advisor builds for explainRecommendation. */
function summaryFor(
  profile: BusinessProfile,
  categories: string[]
): { summary: StructuredSummaryForExplanation; yearlyMonthly: number } {
  const bundle = buildBundle(profile, { categories }, { catalogue: getCatalogue(), priceMode: "mid" });
  const timeline = computeTrackerTimeline(bundle);
  const summary: StructuredSummaryForExplanation = {
    businessType: profile.segment ?? "micro",
    employees: profile.employeeCount,
    sites: profile.numSites,
    bundleItems: bundle.items.map((i) => ({
      productName: i.productName,
      quantity: i.quantity,
      monthlyInr: i.totalMonthlyInr,
      reason: i.reason,
    })),
    monthlyTotalInr: bundle.monthlyTotalInr,
    setupFeeInr: bundle.oneTimeSetupInr,
    contractMonths: bundle.maxContractMonths,
    ruleReasons: bundle.items.map((i) => i.reason),
    installRangeDays: { min: timeline.installRangeMinDays, max: timeline.installRangeMaxDays },
  };
  return { summary, yearlyMonthly: quote(bundle).yearlyPlan.monthlyEquivalentInr };
}

const KIRANA: BusinessProfile = {
  cityTier: 2, employeeCount: 3, numSites: 1, hasGstin: false, gstinStatus: null, segment: "micro",
};
const kirana = summaryFor(KIRANA, ["Connectivity", "Mobile"]);
const total = kirana.summary.monthlyTotalInr;
const totalEnIn = total.toLocaleString("en-IN");

describe("findRupeeAmounts", () => {
  it("reads ₹, Rs, रु, ਰੁ prefixes and rupee words after the number, with en-IN grouping", () => {
    expect(findRupeeAmounts("₹1,697 a month")).toEqual([1697]);
    expect(findRupeeAmounts("Rs. 1,23,456 total")).toEqual([123456]);
    expect(findRupeeAmounts("रु 1500 और ਰੁ 900")).toEqual([1500, 900]);
    expect(findRupeeAmounts("सिर्फ 1500 रुपये महीना")).toEqual([1500]);
  });

  it("parses Devanagari and Gurmukhi digits", () => {
    expect(findRupeeAmounts("₹१,६९७ प्रति माह")).toEqual([1697]);
    expect(findRupeeAmounts("ਮਹੀਨਾਵਾਰ ₹੧,੬੯੭")).toEqual([1697]);
  });

  it("ignores plain counts that are not money", () => {
    expect(findRupeeAmounts("15 of 25 products, 2 staff, 10% off, 24 months")).toEqual([]);
  });
});

describe("checkExplanation: no false positives", () => {
  const profiles: Array<[string, BusinessProfile, string[]]> = [
    ["kirana", KIRANA, ["Connectivity", "Mobile"]],
    ["clinic", { cityTier: 1, employeeCount: 8, numSites: 1, hasGstin: true, gstinStatus: "Active", segment: "prof" }, ["Connectivity", "Voice & Calling", "Cloud & SaaS"]],
    ["factory", { cityTier: 2, employeeCount: 40, numSites: 2, hasGstin: true, gstinStatus: "Active", segment: "mfg" }, ["Connectivity", "IoT", "Security & CCTV"]],
    ["multi-site", { cityTier: 1, employeeCount: 25, numSites: 4, hasGstin: true, gstinStatus: "Active", segment: "multi" }, ["Connectivity", "Mobile", "Security & CCTV", "Cloud & SaaS"]],
  ];

  for (const [name, profile, cats] of profiles) {
    for (const lang of LANGS) {
      it(`template explanation passes the guard (${name}, ${lang})`, () => {
        const { summary } = summaryFor(profile, cats);
        expect(summary.bundleItems.length).toBeGreaterThan(0);
        const text = getTemplateExplanation(summary, lang);
        expect(checkExplanation(text, summary, lang)).toEqual({ ok: true });
      });
    }
  }

  it("template without an install range also passes (en, hi, pa)", () => {
    const { installRangeDays: _drop, ...noRange } = kirana.summary;
    for (const lang of LANGS) {
      expect(checkExplanation(getTemplateExplanation(noRange, lang), noRange, lang)).toEqual({ ok: true });
    }
  });

  it("a correct explanation with counts, the real total, item price, yearly figure and setup fee passes", () => {
    const item = kirana.summary.bundleItems[0];
    const text =
      `Your shop matched 15 of 25 products, and this bundle fits 2 staff at one site. ` +
      `${item.productName} costs ₹${item.monthlyInr.toLocaleString("en-IN")} a month. ` +
      `The transparent monthly total is ₹${totalEnIn} for a 24 month contract. ` +
      `Paying yearly brings it to ₹${kirana.yearlyMonthly.toLocaleString("en-IN")} a month, about 10% less. ` +
      `The setup fee is ₹${kirana.summary.setupFeeInr.toLocaleString("en-IN")}.`;
    expect(checkExplanation(text, kirana.summary, "en")).toEqual({ ok: true });
  });

  it("a correct Hindi explanation with the total in Devanagari digits passes", () => {
    const deva = totalEnIn.replace(/\d/g, (d) => String.fromCharCode(0x0966 + Number(d)));
    const text = `आपकी दुकान के लिए नियमों ने यह बंडल चुना है। इसका मासिक शुल्क ₹${deva} है। कोई छिपा हुआ खर्च नहीं है।`;
    expect(checkExplanation(text, kirana.summary, "hi")).toEqual({ ok: true });
  });

  it("the guard's yearly figure is the same as quote().yearlyPlan", () => {
    expect(allowedRupeeAmounts(kirana.summary).has(kirana.yearlyMonthly)).toBe(true);
  });
});

describe("checkExplanation: rejections", () => {
  it("rejects the audit's Hindi 'free and immediate' installation sentence", () => {
    const text = `आपका मासिक शुल्क ₹${totalEnIn} है। इंस्टॉलेशन तुरंत और मुफ्त होगा।`;
    const r = checkExplanation(text, kirana.summary, "hi");
    expect(r.ok).toBe(false);
  });

  it("rejects free, immediate, guarantee and 'I chose' in en, hi and pa", () => {
    const cases: Array<[string, string]> = [
      ["Installation is free.", "BANNED_FREE"],
      ["इंस्टॉलेशन मुफ़्त है।", "BANNED_FREE"],
      ["ਇੰਸਟਾਲੇਸ਼ਨ ਮੁਫ਼ਤ ਹੈ।", "BANNED_FREE"],
      ["We will connect you instantly.", "BANNED_IMMEDIATE"],
      ["कनेक्शन तुरंत मिलेगा।", "BANNED_IMMEDIATE"],
      ["ਕੁਨੈਕਸ਼ਨ ਤੁਰੰਤ ਮਿਲੇਗਾ।", "BANNED_IMMEDIATE"],
      ["Speed is guaranteed.", "BANNED_GUARANTEE"],
      ["स्पीड की गारंटी है।", "BANNED_GUARANTEE"],
      ["ਸਪੀਡ ਦੀ ਗਾਰੰਟੀ ਹੈ।", "BANNED_GUARANTEE"],
      ["I have chosen this plan for you.", "BANNED_AI_CHOSE"],
      ["मैंने आपके लिए यह प्लान चुना है।", "BANNED_AI_CHOSE"],
      ["ਮੈਂ ਤੁਹਾਡੇ ਲਈ ਇਹ ਪਲਾਨ ਚੁਣਿਆ ਹੈ।", "BANNED_AI_CHOSE"],
    ];
    for (const [text, reason] of cases) {
      expect(checkExplanation(text, kirana.summary, "en"), text).toEqual({ ok: false, reason });
    }
  });

  it("rejects a wrong total of ₹1,500", () => {
    expect(total).not.toBe(1500);
    const text = "The transparent monthly total is ₹1,500 with zero hidden charges.";
    expect(checkExplanation(text, kirana.summary, "en")).toEqual({ ok: false, reason: "RUPEE_AMOUNT" });
  });

  it("rejects a wrong amount written in Devanagari digits", () => {
    expect(checkExplanation("मासिक शुल्क ₹१,५०० है।", kirana.summary, "hi")).toEqual({
      ok: false,
      reason: "RUPEE_AMOUNT",
    });
  });

  it("rejects more than 5 sentences and more than 600 characters", () => {
    const six = "One. Two. Three. Four. Five. Six.";
    expect(checkExplanation(six, kirana.summary, "en")).toEqual({ ok: false, reason: "TOO_MANY_SENTENCES" });
    const sixHi = "एक। दो। तीन। चार। पांच। छह।";
    expect(checkExplanation(sixHi, kirana.summary, "hi")).toEqual({ ok: false, reason: "TOO_MANY_SENTENCES" });
    const long = "a".repeat(GUARD_MAX_CHARS + 1);
    expect(checkExplanation(long, kirana.summary, "en")).toEqual({ ok: false, reason: "TOO_LONG" });
  });
});

describe("explainRecommendation with the guard (mocked Gemini)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = "mock-valid-gemini-key-1234567890";
    process.env.AI_DAILY_CAP = "300";
    resetDailyUsageForTesting(0);
  });

  it("Hindi 'free and immediate' → template with GUARD_ reason; logs the code, never the text", async () => {
    const warn = vi.spyOn(logSafe, "warn");
    const aiText = `आपका मासिक शुल्क ₹${totalEnIn} है। इंस्टॉलेशन तुरंत और मुफ्त होगा। मैंने यह प्लान चुना है।`;
    mockGenerateContent.mockResolvedValueOnce({ text: aiText });

    const res = await explainRecommendation(kirana.summary, "hi");
    expect(res.source).toBe("template");
    expect(res.templateReason).toMatch(/^GUARD_BANNED_/);
    expect(res.text).toBe(getTemplateExplanation(kirana.summary, "hi"));

    const logged = warn.mock.calls.map((c) => c.map(String).join(" ")).join("\n");
    expect(logged).toMatch(/rejected by guard \[BANNED_[A-Z_]+\]/);
    expect(logged).not.toContain("मुफ्त");
    expect(logged).not.toContain(aiText);
    warn.mockRestore();
  });

  it("wrong total ₹1,500 → template with GUARD_RUPEE_AMOUNT", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: "Your shop gets fast broadband and SIMs. The transparent monthly total is ₹1,500. There are no hidden charges.",
    });
    const res = await explainRecommendation(kirana.summary, "en");
    expect(res.source).toBe("template");
    expect(res.templateReason).toBe("GUARD_RUPEE_AMOUNT");
  });

  it("a correct AI explanation stays source='ai'", async () => {
    const aiText = `Your shop matched 15 of 25 products for 3 staff. The rules engine chose this bundle. The transparent monthly total is ₹${totalEnIn} with no hidden charges.`;
    mockGenerateContent.mockResolvedValueOnce({ text: aiText });
    const res = await explainRecommendation(kirana.summary, "en");
    expect(res.source).toBe("ai");
    expect(res.text).toBe(aiText);
  });

  it("the prompt tells the model the rules engine chose and not to promise speed, discounts or free services", async () => {
    mockGenerateContent.mockResolvedValueOnce({ text: `The monthly total is ₹${totalEnIn}. No hidden charges apply here.` });
    await explainRecommendation(kirana.summary, "en");
    const prompt = String(mockGenerateContent.mock.calls[0][0].contents);
    expect(prompt).toContain("The rules engine chose this bundle; you only explain it.");
    expect(prompt).toContain("Do not promise speed, discounts or free services.");
  });
});
