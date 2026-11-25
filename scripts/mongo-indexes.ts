import { existsSync } from "node:fs";
import { MongoClient } from "mongodb";
import { ensureIndexes } from "../src/server/mongo/indexes";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("MONGODB_URI is not set. See plan/v2/SETUP_ACCOUNTS.md.");
    process.exit(1);
  }
  const dbName = process.env.MONGODB_DB || "accel_dev";
  const client = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const db = client.db(dbName);
    await ensureIndexes(db);
    for (const c of ["product_content", "doc_extractions", "offers"]) {
      const idx = await db.collection(c).indexes();
      console.log(`${c}: ${idx.map((i) => i.name).join(", ")}`);
    }
    console.log(`mongo:indexes OK (db ${dbName})`);
  } finally {
    await client.close();
  }
}

main().catch((e: unknown) => {
  console.error("mongo:indexes failed:", e instanceof Error ? e.name : "error");
  process.exit(1);
});
