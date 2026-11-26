import "server-only";
import { desc, eq } from "drizzle-orm";
import { mergeCarts } from "@/domain/cart";
import { getCatalogue } from "../data";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";

/**
 * Moves everything an anonymous user owns to the account they just signed in to. It must finish
 * before the anonymous user is deleted, because deleting a user cascades to these rows.
 * No interactive transaction (neon-http has none): every statement is safe to run again.
 */
export async function linkAnonymousData(db: AnyPgDb, fromId: string, toId: string): Promise<void> {
  if (fromId === toId) return;
  await moveCart(db, fromId, toId);
  await db.update(s.savedQuotes).set({ userId: toId }).where(eq(s.savedQuotes.userId, fromId));
  await moveJourneyState(db, fromId, toId);
  await db.update(s.consents).set({ userId: toId }).where(eq(s.consents.userId, fromId));
  await moveBusinessProfile(db, fromId, toId);
  await db.update(s.orders).set({ userId: toId }).where(eq(s.orders.userId, fromId));
  await db.update(s.kycCases).set({ userId: toId }).where(eq(s.kycCases.userId, fromId));
  await db.update(s.handoffs).set({ userId: toId }).where(eq(s.handoffs.userId, fromId));
  await db.update(s.notifications).set({ userId: toId }).where(eq(s.notifications.userId, fromId));
  await db.update(s.pushSubscriptions).set({ userId: toId }).where(eq(s.pushSubscriptions.userId, fromId));
  await db.update(s.events).set({ userId: toId }).where(eq(s.events.userId, fromId));
}

/** One cart per account: the guest's items join it by the same rule as the guest cart (mergeCarts). */
async function moveCart(db: AnyPgDb, fromId: string, toId: string) {
  const guestCarts = await db.select().from(s.carts).where(eq(s.carts.userId, fromId));
  if (guestCarts.length === 0) return;
  let [target] = await db.select().from(s.carts).where(eq(s.carts.userId, toId)).orderBy(desc(s.carts.createdAt)).limit(1);
  for (const cart of guestCarts) {
    if (!target) {
      await db.update(s.carts).set({ userId: toId }).where(eq(s.carts.id, cart.id));
      target = { ...cart, userId: toId };
      continue;
    }
    const have = await db.select().from(s.cartItems).where(eq(s.cartItems.cartId, target.id));
    const items = await db.select().from(s.cartItems).where(eq(s.cartItems.cartId, cart.id));
    for (const item of items) {
      const same = have.find((h) => h.productId === item.productId);
      if (!same) {
        await db.update(s.cartItems).set({ cartId: target.id }).where(eq(s.cartItems.id, item.id));
        continue;
      }
      const [merged] = mergeCarts([same], [item], getCatalogue());
      if (merged) await db.update(s.cartItems).set({ qty: merged.qty, savedForLater: merged.savedForLater }).where(eq(s.cartItems.id, same.id));
    }
    await db.delete(s.carts).where(eq(s.carts.id, cart.id));
  }
}

/** The guest's journey is the one on screen, so it wins unless the account's copy is newer. */
async function moveJourneyState(db: AnyPgDb, fromId: string, toId: string) {
  const [guest] = await db.select().from(s.journeyStates).where(eq(s.journeyStates.userId, fromId));
  if (!guest) return;
  const [mine] = await db.select().from(s.journeyStates).where(eq(s.journeyStates.userId, toId));
  if (mine && mine.updatedAt > guest.updatedAt) return;
  if (mine) await db.delete(s.journeyStates).where(eq(s.journeyStates.userId, toId));
  await db.update(s.journeyStates).set({ userId: toId }).where(eq(s.journeyStates.userId, fromId));
}

/** One profile per user: the account keeps its own if it has one. */
async function moveBusinessProfile(db: AnyPgDb, fromId: string, toId: string) {
  const mine = await db.select({ id: s.businessProfiles.id }).from(s.businessProfiles).where(eq(s.businessProfiles.userId, toId));
  if (mine.length === 0) await db.update(s.businessProfiles).set({ userId: toId }).where(eq(s.businessProfiles.userId, fromId));
}
