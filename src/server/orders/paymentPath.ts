import "server-only";
import type { AnyPgDb } from "../db/types";
import type { StoredOrder } from "./createOrder";

/** Where the buyer goes next for this order. Payments arrive in V4c; until then, the order page. */
export async function paymentPathFor(_db: AnyPgDb, order: StoredOrder): Promise<string> {
  return `/order/${order.id}`;
}
