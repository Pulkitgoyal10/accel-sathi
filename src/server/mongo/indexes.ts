import type { Db } from "mongodb";

export const DOC_TTL_SECONDS = 30 * 24 * 60 * 60; // documents auto-expire after 30 days

/** Idempotent. Safe to run on every deploy. */
export async function ensureIndexes(db: Db): Promise<void> {
  await db.collection("product_content").createIndex({ productId: 1 }, { unique: true, name: "productId_unique" });
  await db
    .collection("doc_extractions")
    .createIndex({ createdAt: 1 }, { expireAfterSeconds: DOC_TTL_SECONDS, name: "createdAt_ttl_30d" });
  await db.collection("doc_extractions").createIndex({ caseId: 1 }, { name: "caseId" });
  await db.collection("offers").createIndex({ validTo: 1 }, { name: "validTo" });
  await db.collection("offers").createIndex({ id: 1 }, { unique: true, name: "id_unique" });
}
