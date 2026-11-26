import { z } from "zod";
import { cartProfileSchema, cartResponseSchema } from "@/lib/cartContract";

/** Not strict: a price a client sends is dropped unread. */
export const checkoutReviewRequestSchema = z.object({ profile: cartProfileSchema.optional() });

export const checkoutReviewResponseSchema = z.strictObject({
  ok: z.literal(true),
  cart: cartResponseSchema,
  /** Null when nothing in the cart can be ordered. */
  quoteToken: z.string().nullable(),
  /** Only ever the masked form that is stored. */
  gstinMasked: z.string().nullable(),
});
export type CheckoutReview = z.infer<typeof checkoutReviewResponseSchema>;

export const INSTALL_CITIES = [
  "Ahmedabad", "Amritsar", "Bengaluru", "Bhopal", "Chandigarh", "Chennai", "Coimbatore", "Delhi", "Guwahati", "Hyderabad",
  "Indore", "Jaipur", "Kanpur", "Kochi", "Kolkata", "Lucknow", "Ludhiana", "Mumbai", "Nagpur", "Patna", "Pune", "Surat",
] as const;

/** The same rule the server applies to the area (src/server/schemas.ts). */
export const AREA_PATTERN = /^(?!.*\d{4})[\p{L}\p{M}0-9 .,'()/-]{2,60}$/u;
