import { z } from "zod";

/** Shapes shared by the sign-in sheet and the /api/account routes. */
export const channelSchema = z.enum(["email", "phone"]);

export const sendRequestSchema = z.strictObject({
  channel: channelSchema,
  contact: z.string().min(3).max(254),
  /** The contact is only turned into an account if the visitor agreed to it. */
  consent: z.literal(true),
});

export const verifyRequestSchema = z.strictObject({
  channel: channelSchema,
  contact: z.string().min(3).max(254),
  code: z.string().regex(/^\d{6}$/),
  consent: z.literal(true),
  language: z.enum(["en", "hi", "pa"]),
});

const userSchema = z.object({ name: z.string(), contact: z.string() });

export const meResponseSchema = z.object({
  ok: z.literal(true),
  otpMode: z.enum(["demo", "live"]),
  signedIn: z.boolean(),
  guest: z.boolean(),
  user: userSchema.optional(),
});
export const sendResponseSchema = z.object({ ok: z.literal(true), expiresInSeconds: z.number(), demoCode: z.string().optional() });
export const verifyResponseSchema = z.object({ ok: z.literal(true), user: userSchema });

export type MeResponse = z.infer<typeof meResponseSchema>;
export type AccountUser = z.infer<typeof userSchema>;
