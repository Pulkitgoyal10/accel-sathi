// @vitest-environment node
import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { createTestDb, TEST_PII_KEY } from "../helpers/pg";
import { makeConfig } from "../../scripts/seed/config";
import { seedAll } from "../../scripts/seed/load";
import { buildWorld, type World } from "../../scripts/seed/world";

export const TEST_SCALE = 0.05;
/** Fixed anchors so the data does not depend on the clock or on PII_ENC_KEY. */
export const testConfig = (scale = TEST_SCALE) =>
  makeConfig({ scale, piiKey: TEST_PII_KEY, docAnchor: new Date("2026-07-15T00:00:00Z") });

export interface Seeded {
  world: World;
  pg: Awaited<ReturnType<typeof createTestDb>>;
  mongo: Db;
  close: () => Promise<void>;
}

/** Seeds PGlite and an in-memory MongoDB at SEED_SCALE=0.05. */
export async function seedFresh(scale = TEST_SCALE, withMongo = true): Promise<Seeded> {
  const world = buildWorld(testConfig(scale));
  const pg = await createTestDb();
  let server: MongoMemoryServer | undefined;
  let client: MongoClient | undefined;
  let mongo = null as unknown as Db;
  if (withMongo) {
    server = await MongoMemoryServer.create();
    client = await new MongoClient(server.getUri()).connect();
    mongo = client.db("seed_test");
  }
  await seedAll({ pg: pg.db as never, mongo: withMongo ? mongo : null, world });
  return {
    world,
    pg,
    mongo,
    close: async () => {
      await pg.close();
      await client?.close();
      await server?.stop();
    },
  };
}

export const rowsOf = async (s: Seeded, text: string): Promise<Record<string, unknown>[]> =>
  (await s.pg.client.query<Record<string, unknown>>(text)).rows;
