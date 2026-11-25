// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { collectionsFor } from "../../src/server/mongo/collections";
import { ensureIndexes, DOC_TTL_SECONDS } from "../../src/server/mongo/indexes";

let mongod: MongoMemoryServer;
let client: MongoClient;
let db: Db;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  client = await new MongoClient(mongod.getUri()).connect();
  db = client.db("test");
  await ensureIndexes(db);
}, 120_000);
afterAll(async () => {
  await client?.close();
  await mongod?.stop();
});

const loc = { headline: "h", highlights: ["a"], description: "d", faqs: [] };
const product = (productId: string) => ({
  productId,
  locale: { en: loc, hi: loc, pa: loc },
  specs: { speed: "100 Mbps" },
  images: [{ src: "/a.png", alt: "a", w: 10, h: 10 }],
  badges: [],
  reviews: [{ author: "x", rating: 5, text: { en: "ok", hi: "ok", pa: "ok" }, synthetic: true }],
  updatedAt: new Date(),
});

describe("Zod on every write", () => {
  it("rejects bad documents and writes nothing", async () => {
    const c = collectionsFor(db);
    await expect(c.productContent.insertOne({ productId: "" })).rejects.toThrow();
    await expect(c.docExtractions.insertOne({ caseId: "c", docType: "x", fields: { a: "b" }, confidence: { a: 2 }, model: "m", createdAt: new Date() })).rejects.toThrow();
    await expect(c.offers.insertOne({ id: "o", demo: "yes" })).rejects.toThrow();
    await expect(c.nudgeRules.insertOne({ id: "n", channel: "pigeon" })).rejects.toThrow();
    await expect(c.simRuns.insertOne({ seed: 1.5, startedAt: new Date(), ticks: [] })).rejects.toThrow();
    expect(await db.collection("product_content").countDocuments()).toBe(0);
  });

  it("accepts a valid doc, and strips unknown fields", async () => {
    const c = collectionsFor(db);
    await c.productContent.insertOne({ ...product("p-ok"), junk: "x" });
    const got = await c.productContent.findOne({ productId: "p-ok" });
    expect(got?.productId).toBe("p-ok");
    expect(got && "junk" in got).toBe(false);
  });

  it("insertMany validates all before writing any", async () => {
    const c = collectionsFor(db);
    await expect(c.productContent.insertMany([product("p-m1"), { productId: "" }])).rejects.toThrow();
    expect(await c.productContent.findOne({ productId: "p-m1" })).toBeNull();
  });
});

describe("indexes", () => {
  it("productId is unique", async () => {
    const c = collectionsFor(db);
    await c.productContent.insertOne(product("p-dup"));
    await expect(c.productContent.insertOne(product("p-dup"))).rejects.toThrow(/duplicate key/);
  });

  it("doc_extractions.createdAt has a 30-day TTL", async () => {
    const idx = await db.collection("doc_extractions").indexes();
    const ttl = idx.find((i) => i.key && "createdAt" in i.key);
    expect(ttl?.expireAfterSeconds).toBe(DOC_TTL_SECONDS);
    expect(DOC_TTL_SECONDS).toBe(2_592_000);
  });

  it("offers.validTo is indexed and ensureIndexes is idempotent", async () => {
    await ensureIndexes(db);
    const idx = await db.collection("offers").indexes();
    expect(idx.some((i) => i.key && "validTo" in i.key)).toBe(true);
  });
});
