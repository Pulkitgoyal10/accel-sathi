import { type NextRequest } from "next/server";
import { z } from "zod";
import { validateRequest, jsonResponse } from "@/server/routeHandler";
import { getProductById } from "@/server/data";
import { buildBundle } from "@/domain/bundle";
import { quote } from "@/domain/quote";
import { getPopularity } from "@/server/demandSignal";
import { logSafe } from "@/server/logSafe";
import { bundleOutcomes, logDecision, TRACE_HEADER } from "@/server/decisionTrace";
import type { Product } from "@/domain/catalogue";

const ALL_PRODUCT_IDS = [
  "P01", "P02", "P03", "P04", "P05", "P06", "P07", "P08", "P09", "P10",
  "P11", "P12", "P13", "P14", "P15", "P16", "P17", "P18", "P19", "P20",
  "P21", "P22", "P23", "P24", "P25",
];

const QuoteRequestSchema = z.object({
  profile: z.object({
    city: z.string().optional(),
    cityTier: z.number().int().min(1).max(2).default(2),
    employeeCount: z.number().int().min(1).max(500).default(1),
    numSites: z.number().int().min(1).max(100).default(1),
    hasGstin: z.boolean().default(false),
    gstinStatus: z.string().nullable().optional(),
    hasUdyam: z.boolean().optional(),
    segment: z.string().optional(),
    annualTurnoverBand: z.string().optional(),
    deviceCounts: z.object({
      lines: z.number().optional(),
      users: z.number().optional(),
      ips: z.number().optional(),
      channels: z.number().optional(),
      counters: z.number().optional(),
      devices: z.number().optional(),
      cameras: z.number().optional(),
      vehicles: z.number().optional(),
    }).optional(),
  }),
  needs: z.object({
    categories: z.array(z.string()).optional(),
    productIds: z.array(z.string()).optional(),
    recipeName: z.string().optional(),
    maxBudgetInr: z.number().optional(),
  }).optional(),
  options: z.object({
    priceMode: z.enum(["mid", "min", "max"]).default("mid"),
    yearlyDiscountPercent: z.number().min(0).max(50).default(10),
  }).default({ priceMode: "mid", yearlyDiscountPercent: 10 }),
});

export async function POST(request: NextRequest) {
  const start = Date.now();
  const validation = await validateRequest(request, QuoteRequestSchema, "writes");
  if (!validation.ok) {
    return validation.response;
  }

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
    priceMode: options.priceMode ?? "mid",
    popularity: await getPopularity(profile.segment),
  });

  const quoteResult = quote(bundle, {
    yearlyDiscountPercent: options.yearlyDiscountPercent ?? 10,
  });

  logSafe.request("POST", "/api/quote", 200, Date.now() - start);
  logDecision(traceId, "/api/quote", bundleOutcomes(bundle, profile, catalogue));

  return jsonResponse(
    {
      ok: true,
      traceId,
      bundle,
      quote: quoteResult,
    },
    200,
    { [TRACE_HEADER]: traceId }
  );
}
