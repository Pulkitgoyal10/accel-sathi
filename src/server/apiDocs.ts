import { z } from "zod";
import {
  AdvisorRequestSchema,
  ConsentSchema,
  HandoffSchema,
  KycEvaluateSchema,
  GstinLookupSchema,
  UdyamLookupSchema,
  OrderRequestSchema,
  QuoteRequestSchema,
  TrackerQuerySchema,
} from "@/server/schemas";

export interface ApiDocEntry {
  method: "GET" | "POST";
  path: string;
  summary: string;
  /** Where the input is read from. */
  inputIn: "body" | "query" | "none";
  /** JSON Schema generated from the Zod schema the route validates with. */
  schema: Record<string, unknown> | null;
  /** Placeholder-only example. Never a real identifier. */
  example: unknown;
}

function toSchema(schema: z.ZodType): Record<string, unknown> {
  // "input" = what a client sends, so defaults show as optional.
  return z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as Record<string, unknown>;
}

const PLACEHOLDER_ITEM = {
  productId: "P04",
  productName: "Demo Broadband Plan",
  category: "Connectivity",
  unit: "per site",
  quantity: 1,
  unitPriceInr: 1000,
  totalMonthlyInr: 1000,
  oneTimeSetupInr: 0,
  minContractMonths: 12,
  typicalInstallDays: 3,
  reason: "Demo reason",
};

/**
 * Every route that takes input, in display order. Schemas are the real ones the routes
 * validate with; examples use obvious placeholders only.
 */
export function buildApiDocs(): ApiDocEntry[] {
  return [
    {
      method: "POST", path: "/api/advisor", inputIn: "body",
      summary: "Turn free text or button answers into a structured profile and a bundle. AI only extracts and explains; rules decide.",
      schema: toSchema(AdvisorRequestSchema),
      example: { text: "Demo Traders needs internet for a small shop", language: "en", answers: { hasGstin: false, employeeCount: 5, numSites: 1 } },
    },
    {
      method: "POST", path: "/api/quote", inputIn: "body",
      summary: "Deterministic quote for a profile and needs. Same input, same output, with rule IDs.",
      schema: toSchema(QuoteRequestSchema),
      example: { profile: { cityTier: 2, employeeCount: 5, numSites: 1, hasGstin: false, segment: "micro" }, needs: { categories: ["Connectivity"] } },
    },
    {
      method: "POST", path: "/api/lookup/gstin", inputIn: "body",
      summary: "Exact-ID GSTIN registry lookup. Simulated registry; identical response shape for every outcome.",
      schema: toSchema(GstinLookupSchema),
      example: { gstin: "DEMO-GSTIN-PLACEHOLDER" },
    },
    {
      method: "POST", path: "/api/lookup/udyam", inputIn: "body",
      summary: "Exact-ID Udyam registry lookup. Simulated registry; identical response shape for every outcome.",
      schema: toSchema(UdyamLookupSchema),
      example: { udyam: "DEMO-UDYAM-PLACEHOLDER" },
    },
    {
      method: "POST", path: "/api/kyc/evaluate", inputIn: "body",
      summary: "Evaluate a synthetic KYC applicant against the KYC rules.",
      schema: toSchema(KycEvaluateSchema),
      example: { applicantId: "K01", bundleNeedsUdyam: false },
    },
    {
      method: "POST", path: "/api/consent", inputIn: "body",
      summary: "Record consent as a signed, expiring token. Nothing is stored server-side.",
      schema: toSchema(ConsentSchema),
      example: { purposes: ["advisor", "kyc", "order_tracking"], checkboxes: { advisor: true, kyc: true, order_tracking: true }, language: "en" },
    },
    {
      method: "POST", path: "/api/order", inputIn: "body",
      summary: "Place a simulated order. Accepts an optional Idempotency-Key header (UUID v4). Returns a signed order token.",
      schema: toSchema(OrderRequestSchema),
      example: { consentToken: "DEMO-CONSENT-TOKEN", bundle: { items: [PLACEHOLDER_ITEM], monthlyTotalInr: 1000, oneTimeSetupInr: 0, maxContractMonths: 12, maxTypicalInstallDays: 3 }, maskedGstin: "DEMO-MASKED-ID", segment: "micro" },
    },
    {
      method: "GET", path: "/api/tracker", inputIn: "query",
      summary: "Installation tracker timeline for a signed order token. Simulated clock.",
      schema: toSchema(TrackerQuerySchema),
      example: { token: "DEMO-ORDER-TOKEN", speed: "demo" },
    },
    {
      method: "POST", path: "/api/handoff", inputIn: "body",
      summary: "Request a human handoff. Simulated WhatsApp / callback.",
      schema: toSchema(HandoffSchema),
      example: { reason: "Demo reason", preferredLanguage: "en", currentStep: "S3" },
    },
    {
      method: "GET", path: "/api/health", inputIn: "none",
      summary: "Liveness check. No input, no secrets in the response.",
      schema: null, example: null,
    },
    {
      method: "GET", path: "/api/console/feed", inputIn: "none",
      summary: "Latest anonymous demand events (segment, product IDs, timestamp only). Rate limited, never cached.",
      schema: null, example: null,
    },
    {
      method: "GET", path: "/api/specimen/{id}/{doc}", inputIn: "none",
      summary: "Synthetic specimen documents for the demo. Path parameters only; rate limited.",
      schema: null, example: null,
    },
  ];
}
