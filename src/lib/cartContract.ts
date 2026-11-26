/** What /api/cart accepts and returns. Shared by the route and the browser. */
import { z } from "zod";

const productId = z.string().regex(/^P\d{2}$/);

/** Enums and counts only. It chooses eligibility and quantities, never a price. */
export const cartProfileSchema = z.object({
  cityTier: z.number().int().min(1).max(2),
  employeeCount: z.number().int().min(1).max(500),
  numSites: z.number().int().min(1).max(100),
  hasGstin: z.boolean(),
  gstinStatus: z.enum(["Active", "Cancelled", "Suspended", "NotFound"]).nullable(),
  segment: z.enum(["micro", "prof", "multi", "mfg"]).optional(),
});
export type CartProfile = z.infer<typeof cartProfileSchema>;

export const CART_OPS = ["view", "add", "remove", "save_for_later", "move_to_cart"] as const;
export type CartOp = (typeof CART_OPS)[number];

/** Not strict on purpose: anything else a client sends (a price, a quantity) is dropped unread. */
export const cartRequestSchema = z
  .object({ op: z.enum(CART_OPS), productId: productId.optional(), profile: cartProfileSchema.optional() })
  .refine((r) => r.op === "view" || r.productId !== undefined, { path: ["productId"], message: "productId is required" });
export type CartRequest = z.infer<typeof cartRequestSchema>;

const money = z.number().int().min(0);

const line = z.strictObject({
  productId,
  productName: z.string(),
  unit: z.string(),
  quantity: z.number().int().positive(),
  unitPriceInr: money,
  totalMonthlyInr: money,
  oneTimeSetupInr: money,
  /** Set on a line R_DEP added: the product in the cart that needs it. */
  addedFor: z.strictObject({ productId, productName: z.string() }).nullable(),
  /** A demo offer rule that waived this line's setup fee. */
  offer: z.strictObject({ ruleId: z.string(), waivedSetupInr: money }).nullable(),
});

const held = z.strictObject({
  productId,
  productName: z.string(),
  reasons: z.array(z.strictObject({ ruleId: z.string(), message: z.string() })),
});

const addon = z.strictObject({
  productId,
  productName: z.string(),
  unit: z.string(),
  quantity: z.number().int().positive(),
  unitPriceInr: money,
  addedMonthlyInr: money,
  addedSetupInr: money,
  contractMonthsNow: money,
  contractMonthsAfter: money,
  alsoAdds: z.strictObject({ productId, productName: z.string(), monthlyInr: money }).nullable(),
});

export const cartResponseSchema = z.strictObject({
  ok: z.literal(true),
  /** Products the visitor added, in order. Auto-added lines are not here. */
  items: z.array(productId),
  saved: z.array(z.strictObject({ productId, productName: z.string() })),
  /** "profile": priced for the answers sent. "default": 1 person, 1 site, no GSTIN. */
  basis: z.enum(["profile", "default"]),
  priced: z
    .strictObject({
      lines: z.array(line),
      held: z.array(held),
      addons: z.array(addon),
      monthlyTotalInr: money,
      oneTimeSetupInr: money,
      contractMonths: money,
      yearlyPlan: z.strictObject({
        discountPercent: z.number(),
        flag: z.string(),
        monthlyEquivalentInr: money,
        annualTotalInr: money,
        annualSavingsInr: money,
      }),
    })
    .nullable(),
  account: z.strictObject({ signedIn: z.boolean(), canSaveForLater: z.boolean() }),
});
export type CartData = z.infer<typeof cartResponseSchema>;

export type CartError = "CART_FULL" | "UNKNOWN_PRODUCT" | "NOT_IN_CART" | "SIGN_IN_REQUIRED" | "CONSENT_REQUIRED" | "UNAVAILABLE";
