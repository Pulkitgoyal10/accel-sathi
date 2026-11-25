// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";
import * as schema from "../../src/server/db/schema";

/** In-memory Postgres (PGlite) with the same migrations as Neon. */
export async function createTestDb() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../drizzle") });
  return { db, client, close: () => client.close() };
}

/** Fixed test key. Never used outside tests. */
export const TEST_PII_KEY = Buffer.alloc(32, 7);
