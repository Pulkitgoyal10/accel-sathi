import "server-only";
import { z } from "zod";

/**
 * What may be saved of a journey: the step, coded answers and product IDs. Deliberately no free text,
 * GSTIN, trade name, city, KYC data or tokens. Unknown keys are rejected.
 */
const code = z.string().regex(/^[a-z_]{1,24}$/);

export const journeyStateSchema = z.strictObject({
  step: z.number().int().min(1).max(5),
  answers: z
    .strictObject({
      segment: z.enum(["micro", "prof", "multi", "mfg"]).optional(),
      employeeCount: z.number().int().min(1).max(10_000).optional(),
      numSites: z.number().int().min(1).max(1_000).optional(),
      needsCategories: z.array(code).max(12).optional(),
      currentSetup: code.optional(),
    })
    .optional(),
  items: z.array(z.strictObject({ id: z.string().regex(/^P\d{2}$/), qty: z.number().int().min(1).max(100) })).max(25),
});

export type SavedJourney = z.infer<typeof journeyStateSchema>;
