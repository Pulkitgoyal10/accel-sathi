import { z } from "zod";
import { cartProfileSchema } from "@/lib/cartContract";

export const offersRequestSchema = z.object({
  productIds: z.array(z.string().regex(/^P\d{2}$/)).max(30),
  profile: cartProfileSchema.optional(),
});

export const offersResponseSchema = z.strictObject({
  ok: z.literal(true),
  offers: z.array(
    z.strictObject({
      id: z.string(),
      demo: z.boolean(),
      title: z.strictObject({ en: z.string(), hi: z.string(), pa: z.string() }).nullable(),
      kind: z.enum(["yearly_saving", "setup_waived", "install_slot", "info"]),
      ruleId: z.string().optional(),
      amountInr: z.number().int().optional(),
      percent: z.number().optional(),
      orderBy: z.string().optional(),
    })
  ),
  /** Orders placed in this app today that include the product. Only products with at least one. */
  pickedToday: z.array(z.strictObject({ productId: z.string(), productName: z.string(), count: z.number().int().positive() })),
});
export type OffersData = z.infer<typeof offersResponseSchema>;
