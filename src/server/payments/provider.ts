import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const WEBHOOK_SIGNATURE_HEADER = "x-sathi-signature";

export const webhookEventSchema = z.strictObject({
  id: z.string().regex(/^evt_[A-Za-z0-9_.]{8,80}$/),
  type: z.enum(["payment.captured", "payment.failed"]),
  intentId: z.string().regex(/^pi_[A-Za-z0-9_]{8,60}$/),
  amountPaise: z.number().int().positive(),
});
export type WebhookEvent = z.infer<typeof webhookEventSchema>;

/** Razorpay-shaped, so a real gateway can replace the mock later without touching orders. */
export interface PaymentProvider {
  name: string;
  createIntent(order: { orderId: string; amountPaise: number }): Promise<{ intentId: string }>;
  /** The event, only if `signature` was made over exactly these bytes with the shared secret. */
  verifyWebhook(rawBody: string, signature: string | null): WebhookEvent | null;
  /** What the provider knows about an intent. The mock keeps nothing: our own rows are the record. */
  getStatus(intentId: string): Promise<{ intentId: string; status: "unknown" }>;
  /** No money ever moved, so there is nothing to send back. */
  refund(intentId: string): Promise<{ intentId: string; simulated: true }>;
}

/** Fails closed: without a real secret no webhook can be signed or accepted. */
function webhookSecret(): string {
  const secret = process.env.MOCK_WEBHOOK_SECRET;
  if (!secret || secret.length < 16) throw new Error("MOCK_WEBHOOK_SECRET is not set (see plan/v2/SETUP_ACCOUNTS.md §5)");
  return secret;
}

const hmac = (rawBody: string) => createHmac("sha256", webhookSecret()).update(rawBody, "utf8").digest("hex");

export const mockProvider: PaymentProvider & { sign(rawBody: string): string } = {
  name: "mock",
  async createIntent() {
    return { intentId: `pi_mock_${randomBytes(12).toString("hex")}` };
  },
  sign: hmac,
  verifyWebhook(rawBody, signature) {
    if (!signature || !/^[0-9a-f]{64}$/.test(signature)) return null;
    if (!timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(hmac(rawBody), "hex"))) return null;
    try {
      const parsed = webhookEventSchema.safeParse(JSON.parse(rawBody));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  },
  async getStatus(intentId) {
    return { intentId, status: "unknown" };
  },
  async refund(intentId) {
    return { intentId, simulated: true };
  },
};

/** Only the mock exists. Any other value is refused rather than silently simulated. */
export function getProvider() {
  const name = process.env.PAYMENT_PROVIDER ?? "mock";
  if (name !== "mock") throw new Error("Unknown PAYMENT_PROVIDER");
  return mockProvider;
}
