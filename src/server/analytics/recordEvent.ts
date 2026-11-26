import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { hasConsent } from "../auth/consent";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";

/** Short codes and numbers only: no free text can carry personal data into analytics. */
const eventSchema = z.strictObject({
  name: z.string().regex(/^[a-z][a-z0-9_.]{0,39}$/),
  props: z.record(z.string().regex(/^[a-zA-Z]{1,24}$/), z.union([z.string().regex(/^[A-Za-z0-9_-]{0,24}$/), z.number().max(1_000_000), z.boolean()])).default({}),
});

/**
 * The only way the app may write an analytics event (V8a will call it). Without an account that
 * switched analytics on, nothing is stored. Returns whether the event was stored.
 */
export async function recordEvent(db: AnyPgDb, userId: string | null, event: z.input<typeof eventSchema>): Promise<boolean> {
  if (!userId || !(await hasConsent(db, userId, "analytics"))) return false;
  const { name, props } = eventSchema.parse(event);
  await db.insert(s.events).values({ id: `evt_${randomUUID()}`, anonId: `a_${randomUUID()}`, userId, name, props });
  return true;
}
