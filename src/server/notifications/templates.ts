import "server-only";
import type { NotificationTemplate } from "@/domain/notifications";
import { buildTemplates } from "@/lib/notificationTemplates";
import { logSafe } from "../logSafe";
import { collectionsFor } from "../mongo/collections";
import { getDb } from "../mongo/client";

const CACHE_MS = 5 * 60 * 1000;
const READ_TIMEOUT_MS = 1500;

const builtIn = () => new Map<string, NotificationTemplate>(buildTemplates().map((t) => [t.id, t]));
let cached: { at: number; value: Map<string, NotificationTemplate> } | undefined;

export function _resetTemplateCache(): void {
  cached = undefined;
}

/** Mongo notification_templates, over the built-in copy, so a message can always be written. */
export async function getTemplates(now = Date.now()): Promise<Map<string, NotificationTemplate>> {
  if (cached && now - cached.at < CACHE_MS) return cached.value;
  const value = builtIn();
  if (process.env.MONGODB_URI) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const read = (async () => collectionsFor(await getDb()).notificationTemplates.raw.find({}, { projection: { _id: 0 } }).toArray())();
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("template read timeout")), READ_TIMEOUT_MS);
      });
      for (const t of await Promise.race([read, timeout])) value.set(t.id, t as NotificationTemplate);
    } catch (error) {
      logSafe.warn("Notification templates: using the built-in copy", { reason: error instanceof Error ? error.name : "unknown" });
    } finally {
      clearTimeout(timer);
    }
  }
  cached = { at: now, value };
  return value;
}
