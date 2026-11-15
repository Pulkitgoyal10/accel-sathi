import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { validateRequest, NO_STORE_HEADERS } from "@/server/routeHandler";
import { getProductById } from "@/server/data";
import { buildBundle } from "@/domain/bundle";
import { quote } from "@/domain/quote";
import { scrubPii } from "@/server/scrubber";
import {
  extractProfile,
  explainRecommendation,
  getTemplateExplanation,
  type StructuredSummaryForExplanation,
} from "@/server/ai";
import { logSafe } from "@/server/logSafe";
import type { Product } from "@/domain/catalogue";
import type { BusinessProfile } from "@/domain/eligibility";

const ALL_PRODUCT_IDS = [
  "P01", "P02", "P03", "P04", "P05", "P06", "P07", "P08", "P09", "P10",
  "P11", "P12", "P13", "P14", "P15", "P16", "P17", "P18", "P19", "P20",
  "P21", "P22", "P23", "P24", "P25",
];

const AdvisorRequestSchema = z.object({
  text: z.string().max(1000).optional(),
  answers: z.object({
    hasGstin: z.boolean().optional(),
    gstin: z.string().optional(),
    businessType: z.string().optional(),
    segment: z.string().optional(),
    employees: z.number().int().optional(),
    employeeCount: z.number().int().optional(),
    sites: z.number().int().optional(),
    numSites: z.number().int().optional(),
    needs: z.array(z.string()).optional(),
    needsCategories: z.array(z.string()).optional(),
    currentSetup: z.string().optional(),
    monthlySpend: z.number().optional(),
    monthlyTelecomSpendInr: z.number().optional(),
    city: z.string().optional(),
    cityTier: z.number().int().optional(),
  }).optional(),
  language: z.enum(["en", "hi", "pa"]).default("en"),
  state: z.object({
    step: z.string().optional(),
    data: z.record(z.string(), z.any()).optional(),
  }).optional(),
});

/**
 * Normalizes needs category tags to standard domain categories.
 */
function normalizeCategoryNames(needs: string[]): string[] {
  const categories: string[] = [];
  for (const n of needs) {
    const lower = n.toLowerCase();
    if (lower.includes("connectivity") || lower.includes("fibre") || lower.includes("broadband") || lower.includes("wifi")) {
      categories.push("Connectivity");
    }
    if (lower.includes("mobile") || lower.includes("sim")) {
      categories.push("Mobile");
    }
    if (lower.includes("calling") || lower.includes("landline") || lower.includes("voice")) {
      categories.push("Voice & Calling");
    }
    if (lower.includes("cctv") || lower.includes("camera") || lower.includes("security")) {
      categories.push("Security & CCTV");
    }
    if (lower.includes("cloud") || lower.includes("software") || lower.includes("backup")) {
      categories.push("Cloud & SaaS");
    }
    if (lower.includes("iot") || lower.includes("machine") || lower.includes("fleet")) {
      categories.push("IoT");
    }
  }
  return categories.length > 0 ? Array.from(new Set(categories)) : ["Connectivity"];
}

export async function POST(request: NextRequest) {
  const start = Date.now();
  const validation = await validateRequest(request, AdvisorRequestSchema, "ai");
  if (!validation.ok) {
    return validation.response;
  }

  const { text, answers, language = "en", state } = validation.data;
  let source: "ai" | "template" = "template";
  let templateReason: string | undefined;

  // Initialize profile with prior state data if available
  const priorData = state?.data || {};
  let businessType = answers?.businessType || answers?.segment || priorData.segment || null;
  let employeeCount = answers?.employees ?? answers?.employeeCount ?? priorData.employeeCount ?? null;
  let numSites = answers?.sites ?? answers?.numSites ?? priorData.numSites ?? null;
  let needs: string[] = answers?.needs || answers?.needsCategories || priorData.needsCategories || [];
  let currentSetup = answers?.currentSetup || priorData.currentProvider || null;
  const hasGstin: boolean = answers?.hasGstin ?? priorData.hasGstin ?? false;
  const gstinStatus: string | null = priorData.gstinStatus ?? null;
  const cityTier: number = answers?.cityTier ?? priorData.cityTier ?? 2;
  const city: string | undefined = answers?.city || priorData.city || undefined;

  // If free text is provided, scrub PII and extract profile using AI (or rule fallback)
  if (text && text.trim().length > 0) {
    const scrubbedText = scrubPii(text);
    const extraction = await extractProfile(scrubbedText, language);

    source = extraction.source;
    templateReason = extraction.templateReason;

    if (extraction.profile.businessType && !businessType) {
      businessType = extraction.profile.businessType;
    }
    if (extraction.profile.employees && !employeeCount) {
      employeeCount = extraction.profile.employees;
    }
    if (extraction.profile.sites && !numSites) {
      numSites = extraction.profile.sites;
    }
    if (extraction.profile.needs.length > 0 && needs.length === 0) {
      needs = extraction.profile.needs;
    }
    if (extraction.profile.currentSetup && !currentSetup) {
      currentSetup = extraction.profile.currentSetup;
    }
  }

  // Map business type string to domain segment enum
  let segment: string = "micro";
  if (businessType) {
    const bLower = businessType.toLowerCase();
    if (bLower.includes("prof") || bLower.includes("office") || bLower.includes("clinic") || bLower.includes("ca")) {
      segment = "prof";
    } else if (bLower.includes("multi") || bLower.includes("chain") || bLower.includes("branch")) {
      segment = "multi";
    } else if (bLower.includes("mfg") || bLower.includes("factory") || bLower.includes("workshop") || bLower.includes("manufactur")) {
      segment = "mfg";
    } else {
      segment = "micro";
    }
  }

  const finalEmployeeCount = employeeCount && employeeCount > 0 ? employeeCount : 5;
  const finalNumSites = numSites && numSites > 0 ? numSites : 1;
  const normalizedCategories = normalizeCategoryNames(needs);

  // Pure domain profile
  const domainProfile: BusinessProfile = {
    city,
    cityTier,
    employeeCount: finalEmployeeCount,
    numSites: finalNumSites,
    hasGstin,
    gstinStatus,
    segment,
  };

  // Retrieve products using exact-ID getter
  const catalogue: Product[] = ALL_PRODUCT_IDS
    .map((id) => getProductById(id))
    .filter((p): p is Product => p !== null);

  // Build bundle and compute quote using pure domain rules
  const bundle = buildBundle(
    domainProfile,
    { categories: normalizedCategories },
    { catalogue, priceMode: "mid" }
  );

  const quoteResult = quote(bundle);

  // Structured summary strictly containing redacted business parameters
  const structuredSummary: StructuredSummaryForExplanation = {
    businessType: segment,
    employees: finalEmployeeCount,
    sites: finalNumSites,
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
  };

  // Generate explanation
  let explanationText: string;
  if (source === "ai") {
    const explanationResult = await explainRecommendation(structuredSummary, language);
    explanationText = explanationResult.text;
    source = explanationResult.source;
  } else {
    explanationText = getTemplateExplanation(structuredSummary, language);
  }

  // Determine next question in the advisor sequence
  let nextQuestion = "q6_spend";
  if (!priorData.gstin && priorData.hasGstin === undefined) {
    nextQuestion = "q1_gstin";
  } else if (!businessType) {
    nextQuestion = "q2_business";
  } else if (!employeeCount || !numSites) {
    nextQuestion = "q3_scale";
  } else if (needs.length === 0) {
    nextQuestion = "q4_needs";
  } else if (!currentSetup) {
    nextQuestion = "q5_setup";
  } else {
    nextQuestion = "summary";
  }

  logSafe.request("POST", "/api/advisor", 200, Date.now() - start);

  const response = NextResponse.json(
    {
      ok: true,
      profile: {
        ...domainProfile,
        businessType: segment,
        needsCategories: normalizedCategories,
        currentSetup,
      },
      nextQuestion,
      recommendationSummary: {
        monthlyTotalInr: bundle.monthlyTotalInr,
        oneTimeSetupInr: bundle.oneTimeSetupInr,
        maxContractMonths: bundle.maxContractMonths,
        itemCount: bundle.items.length,
        heldCount: bundle.held.length,
      },
      bundle,
      quote: quoteResult,
      explanation: explanationText,
      source,
      ...(templateReason ? { templateReason } : {}),
    },
    {
      headers: {
        ...NO_STORE_HEADERS,
        "X-Accel-Advisor-Source": source,
      },
    }
  );

  return response;
}
