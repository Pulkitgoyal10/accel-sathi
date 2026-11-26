import "server-only";
import { eq } from "drizzle-orm";
import { consentToStore, EMAIL_KINDS, renderNotification, type NotificationKind, type NotificationLocale } from "@/domain/notifications";
import { hasConsent } from "../auth/consent";
import { decryptPII } from "../db/crypto";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { logSafe } from "../logSafe";
import { sendEmail } from "./email";
import { sendPush } from "./push";
import { getTemplates } from "./templates";

export interface NewNotification {
  /** Derived from what caused it, so doing the same work twice writes and sends once. */
  id: string;
  userId: string;
  kind: NotificationKind;
  vars?: Record<string, string>;
  link: string;
  now: Date;
}

/**
 * The only way a live notification is made: check consent, write the in-app row, then push and email
 * if the user agreed to notifications. Returns false when nothing new was written.
 */
export async function notify(db: AnyPgDb, n: NewNotification): Promise<boolean> {
  const needed = consentToStore(n.kind);
  if (needed && !(await hasConsent(db, n.userId, needed))) return false;

  const template = (await getTemplates()).get(n.kind);
  const english = template && renderNotification(template, "en", n.vars ?? {});
  if (!template || !english) throw new Error(`No usable notification template: ${n.kind}`);

  const rows = await db
    .insert(s.notifications)
    .values({ id: n.id, userId: n.userId, kind: n.kind, title: english.title, body: english.body, vars: n.vars ?? {}, link: n.link, createdAt: n.now })
    .onConflictDoNothing()
    .returning({ id: s.notifications.id });
  if (rows.length === 0) return false;

  try {
    await deliver(db, n, template);
  } catch (error) {
    // The in-app row is written. Failing here must not make the job run again and send twice.
    logSafe.error("Delivering a notification failed", error);
  }
  return true;
}

/** Outside the app: only with the notifications consent in force right now. */
async function deliver(db: AnyPgDb, n: NewNotification, template: Parameters<typeof renderNotification>[0]) {
  if (!(await hasConsent(db, n.userId, "notifications"))) return;
  const [user] = await db.select().from(s.users).where(eq(s.users.id, n.userId));
  if (!user) return;
  const locale: NotificationLocale = user.language === "hi" || user.language === "pa" ? user.language : "en";
  const text = renderNotification(template, locale, n.vars ?? {});
  if (!text) return;

  await sendPush(db, n.userId, { title: text.title, body: text.body, url: n.link, tag: n.id });
  if (EMAIL_KINDS.includes(n.kind) && process.env.RESEND_API_KEY && user.emailEnc) {
    await sendEmail(decryptPII(user.emailEnc), text.title, text.body);
  }
}
