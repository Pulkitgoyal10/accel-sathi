import "server-only";
import { MongoClient, type Db } from "mongodb";

/** One cached MongoClient per serverless instance. Global cache survives dev hot-reload. */
const g = globalThis as unknown as { __sathiMongo?: Promise<MongoClient> };

export function createClient(uri: string): MongoClient {
  return new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 5000 });
}

function getClient(): Promise<MongoClient> {
  if (!g.__sathiMongo) {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error("MONGODB_URI is not set (see plan/v2/SETUP_ACCOUNTS.md)");
    const p = createClient(uri).connect();
    p.catch(() => {
      g.__sathiMongo = undefined; // allow a retry on the next call
    });
    g.__sathiMongo = p;
  }
  return g.__sathiMongo;
}

/** The app database (MONGODB_DB, default accel_dev). Never log the URI. */
export async function getDb(): Promise<Db> {
  const client = await getClient();
  return client.db(process.env.MONGODB_DB || "accel_dev");
}
