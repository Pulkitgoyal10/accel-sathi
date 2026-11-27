import "server-only";
import { createHash, randomUUID } from "node:crypto";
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
 * The only way the app may write analytics events. Without an account (anonymous is enough) that
 * switched analytics on, nothing is stored. Returns how many were stored.
 */
export async function recordEvents(db: AnyPgDb, userId: string | null, batch: z.input<typeof eventSchema>[]): Promise<number> {
  if (!userId || batch.length === 0 || !(await hasConsent(db, userId, "analytics"))) return 0;
  // One stable, meaningless ID per account, so one visitor's steps can be counted together.
  const anonId = `a_${createHash("sha256").update(userId).digest("hex").slice(0, 24)}`;
  await db.insert(s.events).values(
    batch.map((event) => {
      const { name, props } = eventSchema.parse(event);
      return { id: `evt_${randomUUID()}`, anonId, userId, name, props };
    })
  );
  return batch.length;
}

export async function recordEvent(db: AnyPgDb, userId: string | null, event: z.input<typeof eventSchema>): Promise<boolean> {
  return (await recordEvents(db, userId, [event])) === 1;
}
