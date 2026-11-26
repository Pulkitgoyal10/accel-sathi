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
  VerifyRequestSchema,
  SearchIndexQuerySchema,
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
      summary: "Deterministic quote for a profile and needs. Same input, same output, with rule IDs. Returns a signed quoteToken (2 h) that /api/order accepts. Always priced at the server's price mode.",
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
      summary: "Place a simulated order from a signed quote token (from /api/quote or /api/advisor). The server re-verifies it and recomputes every price from the catalogue; it never reads a price from the request. Accepts an optional Idempotency-Key header (UUID v4), bound to the request body: the same key with a different body returns 409 IDEMPOTENCY_KEY_REUSED, and a replay is only served after both tokens verify. Returns a signed order token.",
      schema: toSchema(OrderRequestSchema),
      example: { consentToken: "DEMO-CONSENT-TOKEN", quoteToken: "DEMO-QUOTE-TOKEN", yearly: false, segment: "micro" },
    },
    {
      method: "POST", path: "/api/verify", inputIn: "body",
      summary: "Verify a signed quote or order token: checks the signature and expiry, then re-runs the same recompute /api/order uses and says whether today's rules give the same items and totals. Returns only { genuine, recomputed, matches, code, items, monthlyTotalInr, ruleCodes, expiresAt }; a tampered token returns no items. Stores nothing.",
      schema: toSchema(VerifyRequestSchema),
      example: { token: "DEMO-QUOTE-TOKEN.PAYLOAD.SIGNATURE" },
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
      method: "GET", path: "/api/search-index", inputIn: "query",
      summary: "Public product names, highlights and questions for the search palette. No prices. Rate limited.",
      schema: toSchema(SearchIndexQuerySchema),
      example: { lang: "en" },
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
