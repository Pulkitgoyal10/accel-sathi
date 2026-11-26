import "server-only";
import type { Collection } from "mongodb";
import { mongoCollections, type Docs } from "../mongo/collections";

type Extractions = Collection<Docs["doc_extractions"]>;

let override: Extractions | undefined;
/** Tests only. */
export function _setExtractionsForTests(collection: Extractions | undefined): void {
  override = collection;
}

const collection = async (): Promise<Extractions> => override ?? (await mongoCollections()).docExtractions.raw;

/**
 * Mongo holds KYC extraction results, linked to a user only through the KYC case ID (V7a must keep
 * that link). A user with no cases has nothing there, so Mongo is not contacted.
 */
export async function findExtractions(caseIds: string[]): Promise<Docs["doc_extractions"][]> {
  if (caseIds.length === 0) return [];
  return (await collection()).find({ caseId: { $in: caseIds } }, { projection: { _id: 0 } }).toArray();
}

export async function removeExtractions(caseIds: string[]): Promise<void> {
  if (caseIds.length === 0) return;
  await (await collection()).deleteMany({ caseId: { $in: caseIds } });
}
