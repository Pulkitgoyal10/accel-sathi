import "server-only";
import type { AnyPgDb } from "../db/types";
import { expirePendingOrders } from "../payments/settle";
import { relayOutbox } from "./outboxRelay";
import { progressOrders } from "./progressOrders";
import { runReminders } from "./reminders";
import { runRetention } from "./retention";
import { rollupRecent } from "../rollup";

/** Every scheduled job. Each one is safe to run twice, or twice at once. */
export const JOBS = {
  "outbox-relay": (db: AnyPgDb) => relayOutbox(db),
  "expire-pending": async (db: AnyPgDb) => ({ expired: (await expirePendingOrders(db)).length }),
  "progress-orders": (db: AnyPgDb) => progressOrders(db),
  reminders: (db: AnyPgDb) => runReminders(db),
  rollups: (db: AnyPgDb) => rollupRecent(db),
  retention: (db: AnyPgDb) => runRetention(db),
} as const;

export type JobName = keyof typeof JOBS;
export const isJobName = (name: string): name is JobName => Object.hasOwn(JOBS, name);
