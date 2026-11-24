import { type NextRequest } from "next/server";
import { QuoteRequestSchema } from "@/server/schemas";
import { validateRequest, jsonResponse } from "@/server/routeHandler";
import { getCatalogue, getProductById } from "@/server/data";
import { ADDON_SLOTS, addonCandidates, buildBundle } from "@/domain/bundle";
import { quote } from "@/domain/quote";
import { getPopularity } from "@/server/demandSignal";
import { logSafe } from "@/server/logSafe";
import { bundleOutcomes, logDecision, TRACE_HEADER } from "@/server/decisionTrace";
import { issueQuoteToken, SIGNED_PRICE_MODE } from "@/server/quoteIntegrity";
import type { Product } from "@/domain/catalogue";

const ALL_PRODUCT_IDS = [
  "P01", "P02", "P03", "P04", "P05", "P06", "P07", "P08", "P09", "P10",
  "P11", "P12", "P13", "P14", "P15", "P16", "P17", "P18", "P19", "P20",
  "P21", "P22", "P23", "P24", "P25",
];

export async function POST(request: NextRequest) {
  const start = Date.now();
  const validation = await validateRequest(request, QuoteRequestSchema, "writes");
  if (!validation.ok) {
    return validation.response;
  }

  // options.priceMode is still accepted so old clients don't get a 400, but it has no
  // effect: every quote (and its signed token) uses the server's price mode (R-13).
  const { profile, needs = {}, options } = validation.data;
  const { traceId } = validation;

  // Retrieve products using exact-ID getter
  const candidateIds = needs.productIds && needs.productIds.length > 0
    ? needs.productIds
    : ALL_PRODUCT_IDS;

  const catalogue: Product[] = candidateIds
    .map(id => getProductById(id))
    .filter((p): p is Product => p !== null);

  // If requires_one_of dependencies need to be resolved, also provide base connectivity products
  const baseConnectivityIds = ["P01", "P02", "P03", "P04", "P05", "P06"];
  for (const baseId of baseConnectivityIds) {
    if (!catalogue.some(p => p.productId === baseId)) {
      const p = getProductById(baseId);
      if (p) catalogue.push(p);
    }
  }

  const bundle = buildBundle(profile, needs, {
    catalogue,
    priceMode: SIGNED_PRICE_MODE,
    popularity: await getPopularity(profile.segment),
  });

  const quoteResult = quote(bundle, {
    yearlyDiscountPercent: options.yearlyDiscountPercent ?? 10,
  });

  // One-tap add-ons for the quote screen: catalogue slots, eligibility and R_DEP disclosure.
  const addons = addonCandidates(profile, bundle, getCatalogue(), ADDON_SLOTS, SIGNED_PRICE_MODE);

  const outcomes = bundleOutcomes(bundle, profile, catalogue);
  const quoteToken = await issueQuoteToken(bundle, profile, outcomes, traceId);

  logSafe.request("POST", "/api/quote", 200, Date.now() - start);
  logDecision(traceId, "/api/quote", outcomes);

  return jsonResponse(
    {
      ok: true,
      traceId,
      bundle,
      quote: quoteResult,
      quoteToken,
      addons,
    },
    200,
    { [TRACE_HEADER]: traceId }
  );
}
