import "server-only";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { renderNotification, type NotificationLocale } from "@/domain/notifications";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { getTemplates } from "./templates";

export const INBOX_LIMIT = 50;
const varsSchema = z.record(z.string(), z.string());
/** Only paths inside this app are followed. */
const appPath = (link: string | null) => (link && /^\/(?!\/)[A-Za-z0-9_\-/?=&.]*$/.test(link) ? link : null);

/** This user's newest notifications in the reader's language, and how many are unread. */
export async function readInbox(db: AnyPgDb, userId: string, locale: NotificationLocale) {
  const mine = eq(s.notifications.userId, userId);
  const [rows, [unread], templates] = await Promise.all([
    db.select().from(s.notifications).where(mine).orderBy(desc(s.notifications.createdAt), desc(s.notifications.id)).limit(INBOX_LIMIT),
    db.select({ n: count() }).from(s.notifications).where(and(mine, isNull(s.notifications.readAt))),
    getTemplates(),
  ]);
  return {
    unread: Number(unread?.n ?? 0),
    items: rows.map((row) => {
      const vars = varsSchema.safeParse(row.vars);
      const template = templates.get(row.kind);
      // Rows without values (older ones) keep the text they were stored with.
      const text = (vars.success && template && renderNotification(template, locale, vars.data)) || { title: row.title, body: row.body };
      return { id: row.id, kind: row.kind, ...text, link: appPath(row.link), read: row.readAt !== null, demo: row.source === "seed", createdAt: row.createdAt.toISOString() };
    }),
  };
}

/** Marks one of this user's notifications, or all of them. Someone else's ID changes nothing. */
export async function markRead(db: AnyPgDb, userId: string, id: string | null, now = new Date()) {
  await db
    .update(s.notifications)
    .set({ readAt: now })
    .where(and(eq(s.notifications.userId, userId), isNull(s.notifications.readAt), ...(id ? [eq(s.notifications.id, id)] : [])));
}
