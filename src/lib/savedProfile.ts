/**
 * The "saved profile" of this browser tab: what the journey's advisor step worked out, read from
 * sessionStorage only. There are no accounts yet, and nothing here is sent anywhere.
 */
import { z } from "zod";
import type { BusinessProfile } from "@/domain/eligibility";
import { JOURNEY_STATE_KEY } from "@/lib/browsePick";

const profileSchema = z.object({
  segment: z.enum(["micro", "prof", "multi", "mfg"]),
  cityTier: z.number().int(),
  employeeCount: z.number().int().positive(),
  numSites: z.number().int().positive(),
  hasGstin: z.boolean(),
  gstinStatus: z.string().nullable().optional(),
});

export function readSavedProfile(): BusinessProfile | undefined {
  try {
    const raw = sessionStorage.getItem(JOURNEY_STATE_KEY);
    if (!raw) return undefined;
    const state = JSON.parse(raw) as { advisorResult?: { profile?: unknown } };
    const parsed = profileSchema.safeParse(state.advisorResult?.profile);
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}
