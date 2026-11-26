import "server-only";
import { renderNotification } from "@/domain/notifications";
import { buildTemplates } from "@/lib/notificationTemplates";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";

const FALLBACK = new Map(buildTemplates().map((t) => [t.id, t]));

export interface NewNotification {
  /** Derived from what caused it, so doing the same work twice writes one row. */
  id: string;
  userId: string;
  kind: string;
  vars?: Record<string, string>;
  link: string;
  now: Date;
}

/** Writes one in-app notification. Returns false when it already exists. */
export async function notify(db: AnyPgDb, n: NewNotification): Promise<boolean> {
  const template = FALLBACK.get(n.kind);
  const text = template && renderNotification(template, "en", n.vars ?? {});
  if (!text) throw new Error(`No usable notification template: ${n.kind}`);
  const rows = await db
    .insert(s.notifications)
    .values({ id: n.id, userId: n.userId, kind: n.kind, title: text.title, body: text.body, vars: n.vars ?? {}, link: n.link, createdAt: n.now })
    .onConflictDoNothing()
    .returning({ id: s.notifications.id });
  return rows.length > 0;
}
