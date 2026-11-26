import { z } from "zod";

/**
 * Request schemas for every API route that takes input.
 * Next route files may only export HTTP handlers and config, so the schemas live here.
 * /docs/api renders these with z.toJSONSchema(), so the docs cannot drift from the code.
 */

const LanguageSchema = z.enum(["en", "hi", "pa"]);

// --- /api/advisor ---------------------------------------------------------

export const AdvisorAnswersSchema = z.object({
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
  /** Products picked on /browse; exact catalogue IDs only. */
  pickedProductIds: z.array(z.string().regex(/^P\d{2}$/)).max(5).optional(),
});

export const AdvisorRequestSchema = z.object({
  text: z.string().max(1000).optional(),
  userText: z.string().max(1000).optional(),
  answers: AdvisorAnswersSchema.optional(),
  buttonAnswers: AdvisorAnswersSchema.optional(),
  gstinContext: z.object({
    hasGstin: z.boolean().optional(),
    gstin: z.string().optional(),
    tradeName: z.string().optional(),
    cityTier: z.number().int().optional(),
    status: z.string().optional(),
  }).optional(),
  language: LanguageSchema.default("en"),
  state: z.object({
    step: z.string().optional(),
    data: z.record(z.string(), z.any()).optional(),
  }).optional(),
});

// --- /api/consent ---------------------------------------------------------

export const ConsentSchema = z.object({
  purposes: z.array(z.string()).min(1),
  checkboxes: z.record(z.string(), z.boolean()),
  language: LanguageSchema.default("en"),
});

// --- /api/handoff ---------------------------------------------------------

export const HandoffSchema = z.object({
  reason: z.string().max(300).optional(),
  preferredLanguage: LanguageSchema.default("en"),
  currentStep: z.string().max(50).optional(),
});

// --- /api/kyc/evaluate ----------------------------------------------------

export const KycEvaluateSchema = z.object({
  applicantId: z.string().regex(/^K(0[1-9]|1[0-2])$/i, "Applicant ID must be K01 to K12"),
  bundleNeedsUdyam: z.boolean().optional().default(false),
});

// --- /api/lookup/gstin, /api/lookup/udyam ----------------------------------

export const GstinLookupSchema = z.object({
  gstin: z.string().min(1).max(25),
});

export const UdyamLookupSchema = z.object({
  udyam: z.string().min(1).max(30),
});

// --- /api/order -----------------------------------------------------------

export const OrderRequestSchema = z.object({
  consentToken: z.string().min(1).max(4096),
  /** Signed by /api/quote or /api/advisor. The server recomputes every price from it. */
  quoteToken: z.string().min(1).max(4096),
  /** Billing preference only; the discount is fixed server-side. */
  yearly: z.boolean().optional(),
  // Business segment, used only for the anonymous demand signal. Never affects the order.
  segment: z.string().max(20).optional(),
  /** Signed-in checkout only: how the visitor wants to pay (Simulated). */
  paymentMethod: z.enum(["upi_qr", "upi_id", "autopay", "card_test"]).optional(),
  /** Signed-in checkout only: demo install place, city and area. No street address is accepted. */
  install: z
    .object({
      city: z.string().trim().regex(/^[A-Za-z][A-Za-z .'-]{1,39}$/),
      // Letters (any script), a few digits and light punctuation; never a long number such as a phone.
      area: z.string().trim().regex(/^(?!.*\d{4})[\p{L}\p{M}0-9 .,'()\/-]{2,60}$/u),
    })
    .optional(),
});

// --- /api/quote -----------------------------------------------------------

export const QuoteRequestSchema = z.object({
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
  // No price options (R3, R-5/R-13). The price mode and the yearly discount are server
  // constants (SIGNED_PRICE_MODE, YEARLY_DISCOUNT_PERCENT). Zod strips unknown keys, so an
  // old body that still sends `options: { priceMode, yearlyDiscountPercent }` parses and
  // those values are simply never read.
});

// --- /api/tracker (query string) -------------------------------------------

export const TrackerQuerySchema = z.object({
  token: z.string().min(1).max(4096),
  speed: z.enum(["demo"]).optional(),
});

/** POST /api/verify (R5). Defined with its response schema in src/lib/verifyContract.ts. */
export { VerifyRequestSchema } from "@/lib/verifyContract";

/** GET /api/search-index (V2d): only the language. */
export const SearchIndexQuerySchema = z.object({ lang: z.enum(["en", "hi", "pa"]) }).strict();
