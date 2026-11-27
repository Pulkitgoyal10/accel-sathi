import { z } from "zod";
import { DOC_TYPES } from "@/domain/kycExtraction";

/** Shapes shared by the document reader on step 4 and /api/kyc/extract. */
export const MAX_DOC_BYTES = 4 * 1024 * 1024;
export const DOC_MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"] as const;

export const extractFormSchema = z.object({
  consentToken: z.string().min(20).max(2000),
  docType: z.enum(DOC_TYPES),
  /** Set for "Use a sample document". Absent for an upload. */
  sampleId: z.string().regex(/^K(0[1-9]|1[0-2])$/).optional(),
});

const i18nText = z.object({ en: z.string(), hi: z.string(), pa: z.string() });

export const extractResponseSchema = z.object({
  ok: z.literal(true),
  traceId: z.string(),
  docType: z.enum(DOC_TYPES),
  /** "ai": read by the model. "simulated": the pre-extracted sample. "unavailable": nothing was read. */
  reader: z.enum(["ai", "simulated", "unavailable"]),
  status: z.enum(["PASSED", "NEEDS_REVIEW", "FAILED"]),
  ruleCodes: z.array(z.string()),
  reason: i18nText,
  fix: i18nText.nullable(),
  fields: z.array(z.object({ name: z.string(), value: z.string(), confidence: z.number().min(0).max(1) })),
  /** True only when a reviewer can see this: signed in, and the case was stored. */
  saved: z.boolean(),
});
export type ExtractResponse = z.infer<typeof extractResponseSchema>;
