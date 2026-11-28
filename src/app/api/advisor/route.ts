import { NextResponse, type NextRequest } from "next/server";
import { AdvisorRequestSchema } from "@/server/schemas";
import { validateRequest, NO_STORE_HEADERS } from "@/server/routeHandler";
import { bundleOutcomes, logDecision, TRACE_HEADER } from "@/server/decisionTrace";
import { issueQuoteToken } from "@/server/quoteIntegrity";
import { getProductById } from "@/server/data";
import { ADDON_SLOTS, addonCandidates, buildBundle } from "@/domain/bundle";
import { computeTrackerTimeline } from "@/domain/tracker";
import { getPopularity } from "@/server/demandSignal";
import { mergePickedProducts } from "@/domain/browse";
import { findProducts } from "@/domain/productTerms";
import { needCategories } from "@/domain/needs";
import { quote } from "@/domain/quote";
import { scrubPii } from "@/server/scrubber";
import {
  extractProfile,
  explainRecommendation,
  type StructuredSummaryForExplanation,
} from "@/server/ai";
import { logSafe } from "@/server/logSafe";
import { aiCaller } from "@/server/aiCaller";
import { AdvisorResponseSchema } from "@/lib/advisorContract";
import type { Product } from "@/domain/catalogue";
import { evaluate, type BusinessProfile } from "@/domain/eligibility";

const ALL_PRODUCT_IDS = [
  "P01", "P02", "P03", "P04", "P05", "P06", "P07", "P08", "P09", "P10",
  "P11", "P12", "P13", "P14", "P15", "P16", "P17", "P18", "P19", "P20",
  "P21", "P22", "P23", "P24", "P25",
];

export async function POST(request: NextRequest) {
  const start = Date.now();
  const validation = await validateRequest(request, AdvisorRequestSchema, "ai");
  if (!validation.ok) {
    return validation.response;
  }

  const { text, userText, answers, buttonAnswers, gstinContext, language = "en", state } = validation.data;
  const { traceId } = validation;
  const caller = await aiCaller(request.headers, validation.clientIp);
  const effectiveText = text || userText;
  const effectiveAnswers = answers || buttonAnswers;

  let source: "ai" | "template" = "template";
  let templateReason: string | undefined;
  // R7 X-ray: exactly what the model receives (or would receive in template mode). Returned only
  // to this caller, never logged or stored. Empty when there is no free text.
  let aiInput = "";

  // Initialize profile with prior state data if available
  const priorData = state?.data || {};
  let businessType = effectiveAnswers?.businessType || effectiveAnswers?.segment || priorData.segment || null;
  let employeeCount = effectiveAnswers?.employees ?? effectiveAnswers?.employeeCount ?? priorData.employeeCount ?? null;
  let numSites = effectiveAnswers?.sites ?? effectiveAnswers?.numSites ?? priorData.numSites ?? null;
  let needs: string[] = effectiveAnswers?.needs || effectiveAnswers?.needsCategories || priorData.needsCategories || [];
  let currentSetup = effectiveAnswers?.currentSetup || priorData.currentProvider || null;
  const hasGstin: boolean = effectiveAnswers?.hasGstin ?? gstinContext?.hasGstin ?? priorData.hasGstin ?? false;
  const gstinStatus: string | null = gstinContext?.status ?? priorData.gstinStatus ?? null;
  const cityTier: number = effectiveAnswers?.cityTier ?? gstinContext?.cityTier ?? priorData.cityTier ?? 2;
  const city: string | undefined = effectiveAnswers?.city || priorData.city || undefined;

  // Products the buyer typed ("I want a camera"). The rules still decide what is eligible.
  const typed = findProducts(scrubPii(effectiveText));

  // If free text is provided, scrub PII and extract profile using AI (or rule fallback)
  if (effectiveText && effectiveText.trim().length > 0) {
    const scrubbedText = scrubPii(effectiveText);
    aiInput = scrubbedText;
    const extraction = await extractProfile(scrubbedText, language, { caller });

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
  // Retrieve products using exact-ID getter
  const catalogue: Product[] = ALL_PRODUCT_IDS
    .map((id) => getProductById(id))
    .filter((p): p is Product => p !== null);

  // What was typed adds to what was tapped: the buttons are preselected, so text must not lose.
  const typedCategories = catalogue.filter((p) => typed.productIds.includes(p.productId)).map((p) => p.category);
  const normalizedCategories = needCategories([...needs, ...typedCategories]);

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

  // Demand counts for this segment (empty when unknown or on any error)
  const popularity = await getPopularity(segment);

  // Build bundle and compute quote using pure domain rules
  let bundle = buildBundle(
    domainProfile,
    { categories: normalizedCategories },
    { catalogue, priceMode: "mid", popularity }
  );
  // Everything asked for may be held (calling needs a GSTIN). The buyer still gets the
  // connectivity base, and the held products with their reasons.
  if (bundle.items.length === 0) {
    bundle = buildBundle(
      domainProfile,
      { categories: needCategories([...normalizedCategories, "connectivity"]) },
      { catalogue, priceMode: "mid", popularity }
    );
  }

  // Products picked on /browse: an explicit choice wins over the category pick for its slot.
  // Rebuilt in productIds mode, so dependency auto-add (requires_one_of) still applies.
  // A product named in the text counts as picked too, when this profile may have it.
  const typedPicks = typed.picks.filter((id) => {
    const product = catalogue.find((p) => p.productId === id);
    return product !== undefined && evaluate(product, domainProfile, { checkDependencies: false }).eligible;
  });
  const pickedIds = Array.from(new Set([...(effectiveAnswers?.pickedProductIds ?? []), ...typedPicks])).slice(0, 5);
  if (pickedIds.length > 0) {
    const productIds = mergePickedProducts(bundle.items.map((i) => i.productId), pickedIds, catalogue);
    const held = bundle.held;
    bundle = buildBundle(domainProfile, { productIds }, { catalogue, priceMode: "mid", popularity });
    // Rebuilding from the chosen IDs must not forget what was held back, and why.
    bundle.held.push(...held.filter((h) => !bundle.held.some((x) => x.productId === h.productId)));
  }

  const quoteResult = quote(bundle);
  const addons = addonCandidates(domainProfile, bundle, catalogue, ADDON_SLOTS, "mid");
  // Install range for the template explanation comes from the tracker, never a fixed phrase.
  const timeline = computeTrackerTimeline(bundle);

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
    installRangeDays: { min: timeline.installRangeMinDays, max: timeline.installRangeMaxDays },
  };

  // The explanation does not depend on free text: button-only journeys get an AI explanation too.
  // The tag on screen says which one the buyer is reading.
  const explanationResult = await explainRecommendation(structuredSummary, language, { caller });
  const explanationText = explanationResult.text;
  source = explanationResult.source;
  // R4: a guard rejection (GUARD_<reason>) or AI failure is shown as the template tag's reason.
  if (source === "ai") templateReason = undefined;
  else templateReason = explanationResult.templateReason ?? templateReason;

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

  const outcomes = bundleOutcomes(bundle, domainProfile, catalogue);
  const quoteToken = await issueQuoteToken(bundle, domainProfile, outcomes, traceId);

  logSafe.request("POST", "/api/advisor", 200, Date.now() - start);
  logDecision(traceId, "/api/advisor", outcomes);

  const payload = {
    ok: true as const,
    traceId,
    aiInput,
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
    quoteToken,
    addons,
    explanation: explanationText,
    source,
    ...(templateReason ? { templateReason } : {}),
  };

  // The response is checked against its own schema before it leaves (R7: aiInput is capped).
  const out = AdvisorResponseSchema.safeParse(payload);
  if (!out.success) {
    logSafe.error("advisor: response failed its own schema");
    return NextResponse.json(
      { ok: false, code: "INTERNAL_ERROR", message: "Could not prepare a recommendation right now." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const response = NextResponse.json(out.data, {
    headers: {
      ...NO_STORE_HEADERS,
      "X-Accel-Advisor-Source": source,
      [TRACE_HEADER]: traceId,
    },
  });

  return response;
}
