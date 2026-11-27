import { z } from "zod";

/** The funnel, in order. "kyc_start" is the start of verification; "kyc" is passing it. */
export const FUNNEL_EVENTS = ["landing", "advisor", "quote", "kyc_start", "kyc", "order", "paid", "live"] as const;
export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

/** The only properties an event may carry. Each has a closed shape, so none can hold personal data. */
const ALLOWED = {
  step: z.number().int().min(1).max(5),
  segment: z.enum(["micro", "prof", "multi", "mfg"]),
  lang: z.enum(["en", "hi", "pa"]),
  productId: z.string().regex(/^P\d{2}$/),
} as const;
export type FunnelProps = Partial<{ [K in keyof typeof ALLOWED]: z.infer<(typeof ALLOWED)[K]> }>;

/** Unknown keys and unexpected values are removed, never stored. */
export function allowedProps(raw: Record<string, unknown>): FunnelProps {
  return Object.fromEntries(
    Object.entries(ALLOWED).flatMap(([key, schema]) => {
      const parsed = schema.safeParse(raw[key]);
      return parsed.success ? [[key, parsed.data]] : [];
    })
  ) as FunnelProps;
}

export const MAX_BATCH = 20;
export const eventBatchSchema = z.strictObject({
  events: z.array(z.strictObject({ name: z.enum(FUNNEL_EVENTS), props: z.record(z.string(), z.unknown()).default({}) })).min(1).max(MAX_BATCH),
});
export const analyticsConsentSchema = z.strictObject({ granted: z.boolean() });
