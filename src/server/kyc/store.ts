import "server-only";

/**
 * Keeps what a signed-in user agreed to have reviewed: one KYC case per document type, and the
 * masked fields in Mongo, which expire after 30 days. Never the document itself, never a raw value.
 */
import { createHash } from "node:crypto";
import { mongoCollections } from "../mongo/collections";
import { appendConsent } from "../auth/consent";
import { appendAudit } from "../auditLog";
import * as s from "../db/schema";
import type { AnyPgDb } from "../db/types";
import { logSafe } from "../logSafe";
import type { DocType, ExtractionStatus, MaskedField } from "@/domain/kycExtraction";

type ExtractionWriter = { replaceOne(filter: { caseId: string }, doc: unknown, opts: { upsert: boolean }): Promise<void> };

let override: ExtractionWriter | undefined;
/** Tests only. */
export function _setExtractionWriterForTests(writer: ExtractionWriter | undefined): void {
  override = writer;
}

export const liveCaseId = (userId: string, docType: DocType) =>
  `kyc_live_${createHash("sha256").update(`${userId}|${docType}`).digest("hex").slice(0, 20)}`;

export interface CaseToStore {
  userId: string;
  docType: DocType;
  status: ExtractionStatus;
  ruleCodes: string[];
  fields: MaskedField[];
  model: string;
  now: Date;
}

export async function storeCase(db: AnyPgDb, c: CaseToStore): Promise<string> {
  const id = liveCaseId(c.userId, c.docType);
  await appendConsent(db, c.userId, "kyc_review", true, c.now);

  let extractionRef: string | null = id;
  try {
    const writer = override ?? (await mongoCollections()).docExtractions;
    await writer.replaceOne(
      { caseId: id },
      {
        caseId: id,
        docType: c.docType,
        fields: Object.fromEntries(c.fields.map((f) => [f.name, f.value])),
        confidence: Object.fromEntries(c.fields.map((f) => [f.name, f.confidence])),
        model: c.model,
        createdAt: c.now,
        source: "live",
      },
      { upsert: true }
    );
  } catch (error) {
    // The case still reaches a reviewer; it just has no fields to show.
    logSafe.error("Saving extracted document fields failed", error);
    extractionRef = null;
  }

  const row = { status: c.status, ruleCodes: c.ruleCodes, extractionRef, reviewerNote: null, createdAt: c.now };
  await db
    .insert(s.kycCases)
    .values({ id, userId: c.userId, ...row })
    .onConflictDoUpdate({ target: s.kycCases.id, set: row });
  await appendAudit(db, { actor: "system", action: "kyc.evaluate", target: id }, c.now);
  return id;
}
