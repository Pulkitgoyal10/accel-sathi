import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { loadTestEnabled, storeOps } from "../loadtest";
import * as schema from "./schema";

export type Db = ReturnType<typeof createDb>;

function createDb(url: string) {
  // While load testing, count Postgres queries.
  const logger = loadTestEnabled() ? { logQuery: () => void storeOps.postgresRequests++ } : undefined;
  return drizzle(neon(url), { schema, logger });
}

let cached: Db | undefined;

/** Pooled Neon URL (DATABASE_URL). Never log the URL. One client per serverless instance. */
export function getDb(): Db {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (see plan/v2/SETUP_ACCOUNTS.md)");
  cached = createDb(url);
  return cached;
}

export { schema };
