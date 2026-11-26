import "server-only";
import { mergeCarts, type CartEntry } from "@/domain/cart";
import { getCatalogue } from "../data";
import { forUser } from "../account/forUser";
import type { AnyPgDb } from "../db/types";
import { deleteGuestCart, readGuestCart } from "./guestStore";

/** The account's cart (Postgres). Only ever used while the save_progress consent is in force. */
export async function readAccountCart(db: AnyPgDb, userId: string): Promise<CartEntry[]> {
  return forUser(db, userId).cartEntries();
}

export async function writeAccountCart(db: AnyPgDb, userId: string, entries: readonly CartEntry[]): Promise<void> {
  await forUser(db, userId).replaceCart(entries);
}

/**
 * Joins the guest cart into the account's. Postgres is written before the guest copy is removed,
 * and merging twice gives the same result, so a failure part-way is safe to retry.
 */
export async function mergeGuestCart(db: AnyPgDb, userId: string, guestId: string): Promise<CartEntry[]> {
  const guest = await readGuestCart(guestId);
  const account = await readAccountCart(db, userId);
  if (guest.length === 0) return account;
  const merged = mergeCarts(account, guest, getCatalogue());
  await writeAccountCart(db, userId, merged);
  await deleteGuestCart(guestId);
  return merged;
}
