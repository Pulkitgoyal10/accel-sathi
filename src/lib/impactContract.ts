import { z } from "zod";

/** The "This deployment" panel's data: counts only. */
export const impactStatsSchema = z.object({
  ok: z.literal(true),
  /** The first day of the simulated "with Sathi" period. */
  boundaryDay: z.string(),
  seeded: z.object({
    daily: z.array(z.object({ day: z.string(), landing: z.number(), live: z.number() })),
    segments: z.array(z.object({ segment: z.string(), landing: z.number(), live: z.number() })),
  }),
  liveToday: z.array(z.object({ stage: z.string(), count: z.number() })),
  liveOrdersToday: z.number(),
  payments: z.array(z.object({ status: z.string(), source: z.string(), count: z.number() })),
});
export type ImpactStats = z.infer<typeof impactStatsSchema>;
