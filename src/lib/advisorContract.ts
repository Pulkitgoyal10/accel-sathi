import { z } from "zod";

/** Same cap as src/server/scrubber.ts MAX_SCRUBBED_INPUT_LENGTH (that file is server-only). */
export const AI_INPUT_MAX_CHARS = 500;

/**
 * POST /api/advisor response (R7). Shared by the route, which checks its own output before it
 * leaves, and by the /break-it page, which parses what it receives. The fields R7 relies on are
 * typed; the rest of the (larger) journey payload passes through unchanged.
 *
 * `aiInput` is the exact text that was (or, in template mode, would have been) sent to the
 * model: the caller's own text after the PII scrubber and the 500-character cap. It goes back
 * only to that caller and is never logged or stored. Empty when no free text was sent.
 */
export const AdvisorResponseSchema = z
  .object({
    ok: z.literal(true),
    traceId: z.string(),
    aiInput: z.string().max(AI_INPUT_MAX_CHARS),
    recommendationSummary: z
      .object({
        monthlyTotalInr: z.number().int().min(0),
        oneTimeSetupInr: z.number().int().min(0),
        maxContractMonths: z.number().int().min(0),
        itemCount: z.number().int().min(0),
        heldCount: z.number().int().min(0),
      })
      .strict(),
    quoteToken: z.string().min(1),
    explanation: z.string(),
    source: z.enum(["ai", "template"]),
  })
  .passthrough();

export type AdvisorResponse = z.infer<typeof AdvisorResponseSchema>;
