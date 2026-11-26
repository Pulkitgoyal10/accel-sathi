import "server-only";
import { eq } from "drizzle-orm";
import { sendNotification } from "web-push"; // named exports only: there is no default
import { z } from "zod";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { logSafe } from "../logSafe";

/**
 * The server sends to whatever address a subscription names, so only the browsers' own push
 * services are accepted. Anything else would let a caller point our server at any URL.
 */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /(^|\.)push\.apple\.com$/];

export function isPushEndpoint(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.port && !url.username && PUSH_HOSTS.some((h) => h.test(url.hostname));
  } catch {
    return false;
  }
}

export const pushSubscriptionSchema = z.object({
  endpoint: z.string().max(1024).refine(isPushEndpoint, "Not a browser push service"),
  keys: z.object({ p256dh: z.string().regex(/^[A-Za-z0-9_-]{20,200}={0,2}$/), auth: z.string().regex(/^[A-Za-z0-9_-]{8,100}={0,2}$/) }),
});

export function vapidConfig() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** Sends to each of the user's devices. A subscription the service says is gone is removed. Never throws. */
export async function sendPush(db: AnyPgDb, userId: string, message: PushMessage): Promise<number> {
  const vapid = vapidConfig();
  if (!vapid) return 0;
  const rows = await db.select().from(s.pushSubscriptions).where(eq(s.pushSubscriptions.userId, userId));
  let sent = 0;
  for (const row of rows) {
    const parsed = pushSubscriptionSchema.safeParse({ endpoint: row.endpoint, keys: row.keys });
    if (!parsed.success) continue; // seeded placeholders are never contacted
    try {
      await sendNotification(parsed.data, JSON.stringify(message), { vapidDetails: vapid, TTL: 86_400, timeout: 5000 });
      sent++;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await db.delete(s.pushSubscriptions).where(eq(s.pushSubscriptions.id, row.id));
      else logSafe.warn("Web push failed", { status: status ?? 0 });
    }
  }
  return sent;
}
