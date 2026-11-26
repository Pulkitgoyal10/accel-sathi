import type * as s from "../../src/server/db/schema";
import type { SeedConfig } from "./config";
import type { OrderMeta } from "./orders";
import type { QuoteMeta } from "./quotes";
import { allocate, fakerFor, pad } from "./rng";
import type { Quote } from "./types";

type Notification = typeof s.notifications.$inferInsert;
type Note = { kind: string; title: string; body: string; vars?: Record<string, string> };

const ORDER_NOTES: Record<string, Note> = {
  PENDING: { kind: "order_placed", title: "Order placed", body: "We have your order. Complete payment to confirm it." },
  PAID: { kind: "payment_received", title: "Payment received", body: "Thank you. Your payment is confirmed." },
  CONFIRMED: { kind: "docs_verified", title: "Documents verified", body: "Your business documents are verified." },
  INSTALLING: { kind: "install_booked", title: "Installation booked", body: "Your installation slot is booked (simulated)." },
  LIVE: { kind: "line_live", title: "Your connection is live", body: "Your services are live. Welcome aboard (simulated)." },
  CANCELLED: { kind: "order_cancelled", title: "Order cancelled", body: "Your order was cancelled." },
};
const STEPS = ["PENDING", "PAID", "CONFIRMED", "INSTALLING", "LIVE"];
const H = 3_600_000;
const D = 86_400_000;

/**
 * Notifications for registered users: order milestones, failed payment, quote saved and expiring.
 * About 40% unread. Dr. Kavya has exactly 2, both unread (install booked, line live).
 */
export function buildNotifications(cfg: SeedConfig, orders: OrderMeta[], quotes: QuoteMeta[], quoteRows: Quote[]): Notification[] {
  const f = fakerFor(cfg.seed, "notifications");
  const out: Omit<Notification, "readAt">[] = [];
  const fixedUnread = new Set<string>();
  let seq = 0;
  const add = (userId: string, n: Note, link: string | null, at: Date, forceUnread = false) => {
    const id = `ntf_${pad(seq++, 6)}`;
    if (forceUnread) fixedUnread.add(id);
    out.push({ id, userId, kind: n.kind, title: n.title, body: n.body, vars: n.vars ?? null, link, createdAt: at, source: "seed" });
  };

  for (const o of orders) {
    if (!o.profile.registered) continue;
    const link = `/order/${o.id}`;
    const day = (at: Date) => at.toISOString().slice(0, 10);
    const note = (n: Note): Note => ({ ...n, vars: { orderId: o.id, date: day(new Date(o.createdAt.getTime() + o.installDays * D)) } });
    if (o.persona === "kavya") {
      add(o.profile.userId, note(ORDER_NOTES.INSTALLING), link, new Date(o.createdAt.getTime() + 2 * D), true);
      add(o.profile.userId, note(ORDER_NOTES.LIVE), link, new Date(o.createdAt.getTime() + o.installDays * D), true);
      continue;
    }
    // Placed, plus the current milestone (not every step), plus cancellation.
    add(o.profile.userId, note(ORDER_NOTES.PENDING), link, o.createdAt);
    if (o.status !== "PENDING" && o.status !== "CANCELLED") add(o.profile.userId, note(ORDER_NOTES[o.status]), link, new Date(o.createdAt.getTime() + (STEPS.indexOf(o.status) + 1) * 6 * H));
    if (o.status === "CANCELLED") add(o.profile.userId, note(ORDER_NOTES.CANCELLED), link, new Date(o.createdAt.getTime() + 2 * D));
    if (o.persona === "anita")
      add(o.profile.userId, note({ kind: "payment_failed", title: "Payment failed", body: "Your payment did not go through. Retry to keep your slot." }), link, new Date(o.createdAt.getTime() + 5 * 60_000));
  }
  quotes.forEach((q, i) => {
    if (q.profile.persona === "kavya") return; // Dr. Kavya has exactly the 2 documented notifications
    const row = quoteRows[i];
    const link = "/account";
    add(q.profile.userId, { kind: "quote_saved", title: "Quote saved", body: "Your quote is saved. We re-check the price when you open it.", vars: {} }, link, row.createdAt as Date);
    if (row.status === "ACTIVE" && !q.persona)
      add(q.profile.userId, { kind: "quote_expiring", title: "Quote expiring soon", body: "Your saved quote expires soon. Review it before it does.", vars: { date: (row.expiresAt as Date).toISOString().slice(0, 10) } }, link, new Date((row.expiresAt as Date).getTime() - 2 * D));
  });

  const free = out.filter((r) => !fixedUnread.has(r.id as string));
  const flags = allocate(f, free.length, [[true, 0.4], [false, 0.6]] as const);
  const unread = new Set(free.flatMap((r, i) => (flags[i] ? [r.id as string] : [])));
  return out.map((r) => ({
    ...r,
    readAt: fixedUnread.has(r.id as string) || unread.has(r.id as string) ? null : new Date((r.createdAt as Date).getTime() + H),
  }));
}
