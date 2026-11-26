import { z } from "zod";

export const INTENT_ID = /^pi_[A-Za-z0-9_]{8,60}$/;

const money = z.number().int().min(0);

export const intentResponseSchema = z.strictObject({
  ok: z.literal(true),
  orderId: z.string(),
  orderStatus: z.string(),
  amountPaise: money,
  method: z.enum(["upi_qr", "upi_id", "autopay", "card_test"]),
  billing: z.enum(["monthly", "yearly"]),
  monthlyPaise: money,
  yearlyPaise: money,
  yearlySavingsInr: money,
  discountPercent: z.number(),
  expiresAt: z.string().nullable(),
});
export type IntentView = z.infer<typeof intentResponseSchema>;

/** Nothing about a payer is accepted: no UPI ID, no card. */
export const payRequestSchema = z.object({
  outcome: z.enum(["success", "failure", "slow", "double"]),
  method: z.enum(["upi_qr", "upi_id", "autopay"]),
  billing: z.enum(["monthly", "yearly"]),
});

export const orderListResponseSchema = z.strictObject({
  ok: z.literal(true),
  orders: z.array(
    z.strictObject({
      id: z.string(),
      status: z.string(),
      totalInr: z.number(),
      placedOn: z.string(),
      items: z.array(z.string()),
      demo: z.boolean(),
    })
  ),
});
export type OrderList = z.infer<typeof orderListResponseSchema>;
