import type * as s from "../../src/server/db/schema";
import type { SeedConfig } from "./config";
import type { OrderMeta } from "./orders";
import { allocate, fakerFor, pad } from "./rng";
import type { PaymentMethod as Method } from "./types";

type Payment = typeof s.payments.$inferInsert;

/** Spec: UPI QR 45%, UPI ID 25%, Autopay 20%, test card 10%. */
export const METHOD_WEIGHTS: ReadonlyArray<readonly [Method, number]> = [
  ["upi_qr", 45],
  ["upi_id", 25],
  ["autopay", 20],
  ["card_test", 10],
];

const PAID = ["PAID", "CONFIRMED", "INSTALLING", "LIVE"];

/**
 * Paid orders get one successful payment; 7% of them had a failed first attempt that was retried.
 * A third of cancelled orders had a failed attempt. PENDING orders have a pending payment, except
 * Anita's persona order, whose payment failed (so the retry offer shows).
 */
export function buildPayments(cfg: SeedConfig, orders: OrderMeta[]): Payment[] {
  const f = fakerFor(cfg.seed, "payments");
  const rows: Omit<Payment, "method">[] = [];
  const paid = orders.filter((o) => PAID.includes(o.status));
  const retryFlags = allocate(f, paid.length, [[true, 0.07], [false, 0.93]] as const);
  const cancelled = orders.filter((o) => o.status === "CANCELLED");
  const cancelFlags = allocate(f, cancelled.length, [[true, 1 / 3], [false, 2 / 3]] as const);
  let ci = 0;
  let pi = 0;
  let seq = 0;
  const add = (o: OrderMeta, status: string, offsetMin: number) =>
    rows.push({
      id: `pay_${pad(seq, 6)}`,
      orderId: o.id,
      provider: "mock",
      intentId: `pi_seed_${pad(o.index)}_${seq++}`,
      status,
      amountPaise: o.priced.totalPaise,
      createdAt: new Date(o.createdAt.getTime() + offsetMin * 60_000),
      source: "seed",
    });

  for (const o of orders) {
    if (PAID.includes(o.status)) {
      if (retryFlags[pi++]) add(o, "failed", 1);
      add(o, "succeeded", 10);
    } else if (o.status === "PENDING") {
      add(o, o.persona === "anita" ? "failed" : "pending", 2);
    } else if (o.status === "CANCELLED" && cancelFlags[ci++]) {
      add(o, "failed", 5);
    }
  }
  const methods = allocate(f, rows.length, METHOD_WEIGHTS);
  return rows.map((r, i) => ({ ...r, method: methods[i] }));
}
