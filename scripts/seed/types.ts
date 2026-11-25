import type * as s from "../../src/server/db/schema";

export type Quote = typeof s.savedQuotes.$inferInsert;
export type OrderStatus = (typeof s.ORDER_STATUSES)[number];
export type PaymentMethod = (typeof s.PAYMENT_METHODS)[number];
