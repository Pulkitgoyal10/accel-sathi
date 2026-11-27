/** Shapes shared by the console's operations tabs and their route. Nothing here carries personal data. */
import { z } from "zod";

export const OPS_ORDER_STATUSES = ["PENDING", "PAID", "CONFIRMED", "INSTALLING", "LIVE", "CANCELLED"] as const;
export const OPS_SEGMENTS = ["micro", "prof", "multi", "mfg"] as const;
export const OPS_ACTIONS = ["claim", "resolve", "retry_link"] as const;
export type OpsAction = (typeof OPS_ACTIONS)[number];

export const opsQuerySchema = z.object({
  status: z.enum(OPS_ORDER_STATUSES).nullable(),
  segment: z.enum(OPS_SEGMENTS).nullable(),
});

export const opsActionSchema = z.strictObject({ action: z.enum(OPS_ACTIONS), id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/) });

export const opsSchema = z.object({
  ok: z.literal(true),
  kpis: z.object({
    openHandoffs: z.number().int(),
    claimedHandoffs: z.number().int(),
    orders: z.number().int(),
    stuckPending: z.number().int(),
    failedPayments: z.number().int(),
    reviewCases: z.number().int(),
  }),
  handoffs: z.array(
    z.object({ id: z.string(), reasonCode: z.string(), brief: z.string(), status: z.string(), createdAt: z.string(), demo: z.boolean() })
  ),
  orders: z.array(
    z.object({
      id: z.string(),
      status: z.string(),
      segment: z.string().nullable(),
      totalInr: z.number(),
      createdAt: z.string(),
      stuck: z.boolean(),
      demo: z.boolean(),
    })
  ),
  failures: z.array(
    z.object({
      paymentId: z.string(),
      orderId: z.string(),
      amountInr: z.number(),
      createdAt: z.string(),
      demo: z.boolean(),
      /** A retry link was already sent for this order. */
      sent: z.boolean(),
    })
  ),
  popularity: z.array(z.object({ productId: z.string(), name: z.string(), orders: z.number().int() })),
});
export type OpsData = z.infer<typeof opsSchema>;
