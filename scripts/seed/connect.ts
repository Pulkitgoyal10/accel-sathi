/** Connects the seed scripts to the real stores, with the target guard. Never prints a value. */
import { existsSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { Redis } from "@upstash/redis";
import { drizzle } from "drizzle-orm/neon-http";
import { MongoClient } from "mongodb";
import * as schema from "../../src/server/db/schema";
import type { AnyPgDb } from "../../src/server/db/types";
import type { WarmRedis } from "./redis-warm";

export type Target = "dev" | "prod";

/** Must run before makeConfig(): the seed has to hash and encrypt with the same PII_ENC_KEY as the app. */
export function loadLocalEnv(file = ".env.local"): void {
  if (existsSync(file)) process.loadEnvFile(file);
}

export function parseTarget(argv: string[]): Target {
  const arg = argv.find((a) => a.startsWith("--target="));
  const t = arg ? arg.slice("--target=".length) : "dev";
  if (t !== "dev" && t !== "prod") throw new Error("--target must be dev or prod");
  return t;
}

export interface Conn {
  pg: AnyPgDb;
  mongo: ReturnType<MongoClient["db"]>;
  redis: WarmRedis | null;
  close: () => Promise<void>;
  target: Target;
}

export async function connect(target: Target): Promise<Conn> {
  loadLocalEnv();
  const mongoDb = process.env.MONGODB_DB || "accel_dev";
  if (target === "prod") {
    if (process.env.ALLOW_PROD_SEED !== "yes") throw new Error("Refusing to seed prod: set ALLOW_PROD_SEED=yes in the same command (VFINAL only, after the human types go).");
    if (mongoDb !== "accel_prod") throw new Error("--target=prod needs MONGODB_DB=accel_prod and the Neon main-branch URLs.");
  } else if (mongoDb === "accel_prod") {
    throw new Error("--target=dev refuses to run against MONGODB_DB=accel_prod.");
  }
  const pgUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  const mongoUri = process.env.MONGODB_URI;
  if (!pgUrl || !mongoUri) throw new Error("DATABASE_URL(_UNPOOLED) and MONGODB_URI must be set (see plan/v2/SETUP_ACCOUNTS.md).");
  const client = await new MongoClient(mongoUri, { maxPoolSize: 5, serverSelectionTimeoutMS: 5000 }).connect();
  const redis =
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
      ? (new Redis({ url: process.env.UPSTASH_REDIS_REST_URL, token: process.env.UPSTASH_REDIS_REST_TOKEN }) as unknown as WarmRedis)
      : null;
  return {
    pg: drizzle(neon(pgUrl), { schema }) as unknown as AnyPgDb,
    mongo: client.db(mongoDb),
    redis,
    target,
    close: () => client.close(),
  };
}
