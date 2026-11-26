import "server-only";
import { sql, and, eq, gt, lte } from "drizzle-orm";
import { YEARLY_DISCOUNT_PERCENT } from "@/domain/quote";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { notify } from "../notifications/notify";

export const EXPIRY_NOTICE_DAYS = 2;
const DAY_MS = 86_400_000;

/**
 * Time-based notices: a saved quote about to expire (once per quote), and the yearly-billing offer
 * to people with a cart who agreed to marketing (at most once a month). Seeded rows are left alone.
 */
export async function runReminders(db: AnyPgDb, now = new Date()) {
  let sent = 0;

  const expiring = await db
    .select()
    .from(s.savedQuotes)
    .where(
      and(
        eq(s.savedQuotes.source, "live"),
        eq(s.savedQuotes.status, "ACTIVE"),
        gt(s.savedQuotes.expiresAt, now),
        lte(s.savedQuotes.expiresAt, new Date(now.getTime() + EXPIRY_NOTICE_DAYS * DAY_MS))
      )
    )
    .limit(200);
  for (const q of expiring) {
    if (await notify(db, { id: `ntf_exp_${q.id}`, userId: q.userId, kind: "quote_expiring", vars: { date: q.expiresAt.toISOString().slice(0, 10) }, link: "/account", now })) sent++;
  }

  // notify() re-checks the consent; this only narrows who is considered.
  const shoppers = (await db.execute(sql`select distinct carts.user_id as id from carts
    join cart_items on cart_items.cart_id = carts.id and cart_items.saved_for_later = false
    where carts.source = 'live' and carts.user_id is not null
    and exists (select 1 from consents where consents.user_id = carts.user_id and consents.purpose = 'marketing' and consents.granted)
    limit 200`)) as unknown as { rows: { id: string }[] };
  const month = now.toISOString().slice(0, 7);
  for (const { id } of shoppers.rows) {
    if (await notify(db, { id: `ntf_offer_${month}_${id}`, userId: id, kind: "offer_yearly", vars: { percent: String(YEARLY_DISCOUNT_PERCENT) }, link: "/cart", now })) sent++;
  }

  return { reminders: sent };
}
