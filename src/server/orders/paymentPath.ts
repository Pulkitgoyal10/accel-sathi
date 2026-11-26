import "server-only";
import { ensureIntent } from "../payments/intents";
import type { AnyPgDb } from "../db/types";
import type { StoredOrder } from "./createOrder";

/** Where the buyer goes next: the payment while the order is unpaid, otherwise the order itself. */
export async function paymentPathFor(db: AnyPgDb, order: StoredOrder): Promise<string> {
  if (order.status !== "PENDING") return `/order/${order.id}`;
  const payment = await ensureIntent(db, order, order.details.paymentMethod ?? "upi_qr");
  return `/pay/mock/${payment.intentId}`;
}
