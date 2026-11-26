import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, like } from "drizzle-orm";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";

/**
 * Every query about an account goes through here. The user ID is fixed once, from a verified
 * session, so no later call can ask about anyone else: a by-ID lookup of another user's row
 * finds nothing, exactly like an ID that does not exist.
 */
export function forUser(db: AnyPgDb, userId: string) {
  if (!userId) throw new Error("forUser needs the session's user ID");
  const mine = {
    quotes: s.savedQuotes.userId,
    orders: s.orders.userId,
    notifications: s.notifications.userId,
  };

  const mine_removeNotices = async (kindPattern: string) => {
    await db.delete(s.notifications).where(and(eq(s.notifications.userId, userId), like(s.notifications.kind, kindPattern)));
  };

  return {
    userId,
    async user() {
      const [row] = await db.select().from(s.users).where(eq(s.users.id, userId));
      return row ?? null;
    },

    // ---- saved quotes ----
    quotes(limit = 100) {
      return db.select().from(s.savedQuotes).where(eq(mine.quotes, userId)).orderBy(desc(s.savedQuotes.createdAt)).limit(limit);
    },
    async quote(id: string) {
      const [row] = await db.select().from(s.savedQuotes).where(and(eq(s.savedQuotes.id, id), eq(mine.quotes, userId))).limit(1);
      return row ?? null;
    },
    async quoteByTokenHash(hash: string) {
      const [row] = await db
        .select()
        .from(s.savedQuotes)
        .where(and(eq(s.savedQuotes.quoteTokenHash, hash), eq(mine.quotes, userId)))
        .limit(1);
      return row ?? null;
    },
    async addQuote(row: Omit<typeof s.savedQuotes.$inferInsert, "userId">) {
      await db.insert(s.savedQuotes).values({ ...row, userId });
    },

    // ---- journey ----
    async journey() {
      const [row] = await db.select().from(s.journeyStates).where(eq(s.journeyStates.userId, userId));
      return row ?? null;
    },
    async saveJourney(row: { step: number; answers: unknown; items: unknown; updatedAt: Date }) {
      await db.insert(s.journeyStates).values({ userId, ...row }).onConflictDoUpdate({ target: s.journeyStates.userId, set: row });
    },

    // ---- orders and their children, reached only through an owned order ----
    orders() {
      return db.select().from(s.orders).where(eq(mine.orders, userId)).orderBy(desc(s.orders.createdAt));
    },
    async order(id: string) {
      const [order] = await db.select().from(s.orders).where(and(eq(s.orders.id, id), eq(mine.orders, userId))).limit(1);
      if (!order) return null;
      const [items, events, payments] = await Promise.all([
        db.select().from(s.orderItems).where(eq(s.orderItems.orderId, order.id)).orderBy(asc(s.orderItems.id)),
        db.select().from(s.orderEvents).where(eq(s.orderEvents.orderId, order.id)).orderBy(asc(s.orderEvents.at)),
        db.select().from(s.payments).where(eq(s.payments.orderId, order.id)).orderBy(asc(s.payments.createdAt)),
      ]);
      return { order, items, events, payments };
    },
    async orderChildren() {
      const ids = (await db.select({ id: s.orders.id }).from(s.orders).where(eq(mine.orders, userId))).map((r) => r.id);
      if (ids.length === 0) return { items: [], events: [], payments: [] };
      const [items, events, payments] = await Promise.all([
        db.select().from(s.orderItems).where(inArray(s.orderItems.orderId, ids)),
        db.select().from(s.orderEvents).where(inArray(s.orderEvents.orderId, ids)),
        db.select().from(s.payments).where(inArray(s.payments.orderId, ids)),
      ]);
      return { items, events, payments };
    },

    // ---- notifications ----
    notifications() {
      return db.select().from(s.notifications).where(eq(mine.notifications, userId)).orderBy(desc(s.notifications.createdAt));
    },
    async notification(id: string) {
      const [row] = await db
        .select()
        .from(s.notifications)
        .where(and(eq(s.notifications.id, id), eq(mine.notifications, userId)))
        .limit(1);
      return row ?? null;
    },

    // ---- the rest ----
    async businessProfile() {
      const [row] = await db.select().from(s.businessProfiles).where(eq(s.businessProfiles.userId, userId)).limit(1);
      return row ?? null;
    },
    consents() {
      return db.select().from(s.consents).where(eq(s.consents.userId, userId)).orderBy(asc(s.consents.createdAt));
    },
    sessions() {
      return db.select().from(s.sessions).where(eq(s.sessions.userId, userId));
    },
    carts() {
      return db.select().from(s.carts).where(eq(s.carts.userId, userId));
    },
    async cartItems() {
      const ids = (await db.select({ id: s.carts.id }).from(s.carts).where(eq(s.carts.userId, userId))).map((r) => r.id);
      return ids.length === 0 ? [] : db.select().from(s.cartItems).where(inArray(s.cartItems.cartId, ids));
    },
    /** The account's one cart (V4a): the newest, should an older one exist. */
    async cartEntries() {
      const [cart] = await db.select().from(s.carts).where(eq(s.carts.userId, userId)).orderBy(desc(s.carts.createdAt)).limit(1);
      if (!cart) return [];
      const rows = await db.select().from(s.cartItems).where(eq(s.cartItems.cartId, cart.id)).orderBy(asc(s.cartItems.id));
      return rows.map((r) => ({ productId: r.productId, qty: r.qty, savedForLater: r.savedForLater }));
    },
    /**
     * Makes the cart hold exactly these entries. There is no interactive transaction, so rows are
     * written before leftovers are removed, and new IDs are fixed so a repeat changes nothing.
     */
    async replaceCart(entries: readonly { productId: string; qty: number; savedForLater: boolean }[]) {
      const newest = () => db.select().from(s.carts).where(eq(s.carts.userId, userId)).orderBy(desc(s.carts.createdAt)).limit(1);
      let [cart] = await newest();
      if (!cart) {
        await db.insert(s.carts).values({ id: `cart_u_${userId}`, userId }).onConflictDoNothing();
        [cart] = await newest();
      }
      const rows = await db.select().from(s.cartItems).where(eq(s.cartItems.cartId, cart.id));
      const kept = new Set<string>();
      for (const { productId, qty, savedForLater } of entries) {
        const same = rows.find((r) => r.productId === productId);
        const id = same?.id ?? `ci_${cart.id}_${productId}`;
        kept.add(id);
        if (same) await db.update(s.cartItems).set({ qty, savedForLater }).where(eq(s.cartItems.id, id));
        else {
          await db
            .insert(s.cartItems)
            .values({ id, cartId: cart.id, productId, qty, savedForLater })
            .onConflictDoUpdate({ target: s.cartItems.id, set: { qty, savedForLater } });
        }
      }
      const gone = rows.filter((r) => !kept.has(r.id)).map((r) => r.id);
      if (gone.length > 0) await db.delete(s.cartItems).where(inArray(s.cartItems.id, gone));
    },
    /** One browser, one owner: whoever is signed in on it now takes over its endpoint. */
    async savePushSubscription(endpoint: string, keys: { p256dh: string; auth: string }) {
      await db
        .insert(s.pushSubscriptions)
        .values({ id: `psub_${randomUUID()}`, userId, endpoint, keys })
        .onConflictDoUpdate({ target: s.pushSubscriptions.endpoint, set: { userId, keys, createdAt: new Date() } });
    },
    async removePushSubscription(endpoint: string) {
      await db.delete(s.pushSubscriptions).where(and(eq(s.pushSubscriptions.userId, userId), eq(s.pushSubscriptions.endpoint, endpoint)));
    },
    pushSubscriptions() {
      return db.select().from(s.pushSubscriptions).where(eq(s.pushSubscriptions.userId, userId));
    },
    kycCases() {
      return db.select().from(s.kycCases).where(eq(s.kycCases.userId, userId));
    },
    handoffs() {
      return db.select().from(s.handoffs).where(eq(s.handoffs.userId, userId));
    },
    events() {
      return db.select().from(s.events).where(eq(s.events.userId, userId));
    },

    // ---- removal by consent withdrawal ----
    async removeSavedProgress() {
      await db.delete(s.savedQuotes).where(eq(s.savedQuotes.userId, userId));
      await db.delete(s.journeyStates).where(eq(s.journeyStates.userId, userId));
      await db.delete(s.carts).where(eq(s.carts.userId, userId));
      await mine_removeNotices("quote_%");
    },
    removeNotices: (kindPattern: string) => mine_removeNotices(kindPattern),
    async removeEvents() {
      await db.delete(s.events).where(eq(s.events.userId, userId));
    },
    async removePushSubscriptions() {
      await db.delete(s.pushSubscriptions).where(eq(s.pushSubscriptions.userId, userId));
    },
  };
}

export type ForUser = ReturnType<typeof forUser>;
