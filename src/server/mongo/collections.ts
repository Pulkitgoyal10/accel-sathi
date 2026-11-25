import "server-only";
import { z } from "zod";
import type { Collection, Db, Document, Filter } from "mongodb";
import { getDb } from "./client";

const sourceField = z.enum(["seed", "live"]).default("live");
const localized = <T extends z.ZodType>(t: T) => z.object({ en: t, hi: t, pa: t });

export const productContentSchema = z.object({
  productId: z.string().min(1),
  locale: localized(
    z.object({
      headline: z.string().min(1),
      highlights: z.array(z.string()),
      description: z.string(),
      faqs: z.array(z.object({ q: z.string(), a: z.string() })),
    })
  ),
  specs: z.record(z.string(), z.unknown()),
  images: z.array(z.object({ src: z.string(), alt: z.string(), w: z.number().int().positive(), h: z.number().int().positive(), blur: z.string().optional() })),
  model3d: z.object({ kind: z.string(), params: z.record(z.string(), z.unknown()) }).optional(),
  badges: z.array(z.string()),
  reviews: z.array(z.object({ author: z.string(), rating: z.number().min(1).max(5), text: localized(z.string()), synthetic: z.literal(true) })),
  updatedAt: z.date(),
  source: sourceField,
});

export const docExtractionSchema = z.object({
  caseId: z.string().min(1),
  docType: z.string().min(1),
  fields: z.record(z.string(), z.string()), // masked values only
  confidence: z.record(z.string(), z.number().min(0).max(1)),
  model: z.string(),
  createdAt: z.date(), // TTL index (30 days)
  source: sourceField,
});

export const offerSchema = z.object({
  id: z.string().min(1),
  title: localized(z.string().min(1)),
  condition: z.unknown(), // DSL, evaluated by src/domain
  benefit: z.unknown(),
  validFrom: z.date(),
  validTo: z.date(),
  badge: z.string().optional(),
  demo: z.boolean(), // false only for rules that really exist (the yearly discount)
  source: sourceField,
});

export const nudgeRuleSchema = z.object({
  id: z.string().min(1),
  trigger: z.object({ event: z.string(), state: z.record(z.string(), z.unknown()).optional() }),
  channel: z.enum(["in_app", "push", "email", "whatsapp"]),
  templateId: z.string().min(1),
  cooldown: z.number().int().nonnegative(), // seconds
  requiresConsent: z.boolean(),
  source: sourceField,
});

export const notificationTemplateSchema = z.object({
  id: z.string().min(1),
  texts: localized(z.object({ title: z.string(), body: z.string() })),
  variables: z.array(z.string()),
  source: sourceField,
});

export const simRunSchema = z.object({
  seed: z.number().int(),
  startedAt: z.date(),
  ticks: z.array(z.record(z.string(), z.unknown())),
  source: sourceField,
});

const defs = {
  product_content: productContentSchema,
  doc_extractions: docExtractionSchema,
  offers: offerSchema,
  nudge_rules: nudgeRuleSchema,
  notification_templates: notificationTemplateSchema,
  sim_runs: simRunSchema,
} as const;

export type CollectionName = keyof typeof defs;
export type Docs = { [K in CollectionName]: z.infer<(typeof defs)[K]> };

/** A typed collection whose every write is Zod-parsed first. */
export interface ValidatedCollection<T extends Document> {
  raw: Collection<T>;
  insertOne(doc: unknown): Promise<void>;
  insertMany(docs: unknown[]): Promise<void>;
  replaceOne(filter: Filter<T>, doc: unknown, opts?: { upsert?: boolean }): Promise<void>;
  /** Validates every doc, then upserts by `key` in one bulk write (idempotent seeding). */
  bulkUpsert(key: keyof T & string, docs: unknown[]): Promise<number>;
  findOne(filter: Filter<T>): Promise<T | null>;
}

export function validated<K extends CollectionName>(db: Db, name: K): ValidatedCollection<Docs[K]> {
  const schema = defs[name] as unknown as z.ZodType<Docs[K]>;
  const raw = db.collection<Docs[K]>(name);
  type Row = Docs[K];
  return {
    raw,
    async insertOne(doc) {
      await raw.insertOne(schema.parse(doc) as never);
    },
    async insertMany(docs) {
      await raw.insertMany(docs.map((d) => schema.parse(d)) as never);
    },
    async replaceOne(filter, doc, opts) {
      await raw.replaceOne(filter, schema.parse(doc) as never, { upsert: opts?.upsert });
    },
    async bulkUpsert(key, docs) {
      const parsed = docs.map((d) => schema.parse(d) as Row);
      if (parsed.length === 0) return 0;
      const res = await raw.bulkWrite(
        parsed.map((d) => ({
          replaceOne: { filter: { [key]: (d as Record<string, unknown>)[key] } as Filter<Row>, replacement: d as never, upsert: true },
        })) as never
      );
      return res.upsertedCount + res.modifiedCount + res.matchedCount;
    },
    async findOne(filter) {
      return (await raw.findOne(filter, { projection: { _id: 0 } })) as Row | null;
    },
  };
}

/** Typed accessors on the app database. */
export async function mongoCollections() {
  return collectionsFor(await getDb());
}

export function collectionsFor(db: Db) {
  return {
    productContent: validated(db, "product_content"),
    docExtractions: validated(db, "doc_extractions"),
    offers: validated(db, "offers"),
    nudgeRules: validated(db, "nudge_rules"),
    notificationTemplates: validated(db, "notification_templates"),
    simRuns: validated(db, "sim_runs"),
  };
}
