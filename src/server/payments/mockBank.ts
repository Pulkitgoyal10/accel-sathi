import "server-only";
import { after, NextRequest } from "next/server";
import { POST as webhookRoute } from "@/app/api/payments/webhook/route";
import { logSafe } from "../logSafe";
import { mockProvider, WEBHOOK_SIGNATURE_HEADER, type WebhookEvent } from "./provider";

export const BANK_OUTCOMES = ["success", "failure", "slow", "double"] as const;
export type BankOutcome = (typeof BANK_OUTCOMES)[number];

export const SLOW_BANK_MS = 20_000;
let slowDelayMs = SLOW_BANK_MS;
/** Runs work after the response has been sent; the platform keeps the function alive for it. */
let runLater: (work: () => Promise<void>) => void = (work) => after(work);

/** Tests only. */
export function _setBankTimingForTests(delayMs = SLOW_BANK_MS, later?: typeof runLater): void {
  slowDelayMs = delayMs;
  runLater = later ?? ((work) => after(work));
}

/**
 * Signs the event and hands it to the real webhook route, so signature checking and de-duplication
 * run exactly as for an outside call. There is no network hop: the handler is called in this process.
 */
export async function deliver(event: WebhookEvent): Promise<Response> {
  const body = JSON.stringify(event);
  return webhookRoute(
    new NextRequest("http://mock-bank.internal/api/payments/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", [WEBHOOK_SIGNATURE_HEADER]: mockProvider.sign(body) },
      body,
    })
  );
}

/**
 * Plays the bank. The event ID is fixed per intent and result, so tapping twice, or twice at once,
 * is one event to the webhook.
 */
export async function playBank(intent: { intentId: string; amountPaise: number }, outcome: BankOutcome): Promise<void> {
  const type = outcome === "failure" ? "payment.failed" : "payment.captured";
  const event: WebhookEvent = { id: `evt_${intent.intentId}.${type.split(".")[1]}`, type, intentId: intent.intentId, amountPaise: intent.amountPaise };
  if (outcome === "slow") {
    runLater(async () => {
      await new Promise((resolve) => setTimeout(resolve, slowDelayMs));
      const res = await deliver(event);
      if (!res.ok) logSafe.warn("mock bank: slow webhook was not accepted", { status: res.status });
    });
    return;
  }
  const results = await Promise.all(outcome === "double" ? [deliver(event), deliver(event)] : [deliver(event)]);
  if (results.some((r) => !r.ok)) throw new Error("The webhook did not accept the event");
}
