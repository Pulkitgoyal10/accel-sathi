import { NextResponse, type NextRequest } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { DOC_MIME_TYPES, MAX_DOC_BYTES, extractFormSchema, extractResponseSchema, type ExtractResponse } from "@/lib/kycExtractContract";
import { decideExtraction, maskFields, type ReadFields } from "@/domain/kycExtraction";
import type { KycExtractedDocData } from "@/domain/kyc";
import { NO_STORE_HEADERS, jsonResponse } from "@/server/routeHandler";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/server/ratelimit";
import { verifyConsentToken } from "@/server/tokens";
import { getGstinRecord, getSpecimenKycData, getUdyamRecord } from "@/server/data";
import { scrubPii } from "@/server/scrubber";
import { admitAiCall } from "@/server/aiLimits";
import { aiCaller } from "@/server/aiCaller";
import { aiErrorCode } from "@/server/ai";
import { getDocReader } from "@/server/kyc/reader";
import { storeCase } from "@/server/kyc/store";
import { signedInAccount } from "@/server/orders/account";
import { notify } from "@/server/notifications/notify";
import { logSafe } from "@/server/logSafe";
import { TRACE_HEADER } from "@/server/decisionTrace";

export const runtime = "nodejs";
export const maxDuration = 60;

const fail = (status: number, code: string) => NextResponse.json({ ok: false, code }, { status, headers: NO_STORE_HEADERS });

/** Room for the multipart boundaries and the three short fields beside the file. */
const MAX_FORM_BYTES = MAX_DOC_BYTES + 20_000;

/** The whole body, or null once it passes `max`. Content-Length can be absent, so bytes are counted. */
async function readCapped(request: NextRequest, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const stream = request.body?.getReader();
  while (stream) {
    const { done, value } = await stream.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await stream.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

/** The first bytes must match the declared type, whatever the file is named. */
function looksLike(bytes: Buffer, mime: string): boolean {
  if (mime === "image/png") return bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  if (mime === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/webp") return bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP";
  return bytes.subarray(0, 5).toString("latin1") === "%PDF-";
}

/**
 * POST /api/kyc/extract (multipart): one document, one answer. The file stays in memory for this
 * request: it is never written to disk, a store or a log.
 */
export async function POST(request: NextRequest) {
  const start = Date.now();
  const clientIp = getClientIp(request);
  const limit = await checkRateLimit(clientIp, "ai");
  if (!limit.success) return rateLimitResponse(limit);

  if (!(request.headers.get("content-type") ?? "").startsWith("multipart/form-data")) return fail(415, "UNSUPPORTED_MEDIA_TYPE");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_FORM_BYTES) return fail(413, "PAYLOAD_TOO_LARGE");

  let form: FormData;
  try {
    const body = await readCapped(request, MAX_FORM_BYTES);
    if (!body) return fail(413, "PAYLOAD_TOO_LARGE");
    form = await new Response(body, { headers: { "content-type": request.headers.get("content-type")! } }).formData();
  } catch {
    return fail(400, "INVALID_REQUEST");
  }
  const parsed = extractFormSchema.safeParse({
    consentToken: form.get("consentToken"),
    docType: form.get("docType"),
    sampleId: form.get("sampleId") ?? undefined,
  });
  if (!parsed.success) return fail(400, "VALIDATION_FAILED");
  const { consentToken, docType, sampleId } = parsed.data;

  const consent = await verifyConsentToken(consentToken);
  if (!consent.valid || !consent.claims?.purposes.includes("kyc")) return fail(403, "CONSENT_REQUIRED");

  const specimen = sampleId ? getSpecimenKycData(sampleId) : null;
  let bytes: Buffer;
  let mimeType: string;
  if (sampleId) {
    if (!specimen?.documents[docType]?.present) return fail(404, "SAMPLE_NOT_FOUND");
    bytes = await fs.readFile(path.join(process.cwd(), "src/server/specimens", `${sampleId}_${docType}.png`));
    mimeType = "image/png";
  } else {
    const file = form.get("file");
    if (!file || typeof file === "string") return fail(400, "VALIDATION_FAILED");
    if (file.size > MAX_DOC_BYTES) return fail(413, "PAYLOAD_TOO_LARGE");
    mimeType = file.type;
    if (!(DOC_MIME_TYPES as readonly string[]).includes(mimeType)) return fail(415, "UNSUPPORTED_MEDIA_TYPE");
    bytes = Buffer.from(await file.arrayBuffer());
    if (!looksLike(bytes, mimeType)) return fail(415, "UNSUPPORTED_MEDIA_TYPE");
  }

  let reader: ExtractResponse["reader"] = "unavailable";
  let fields: ReadFields = {};
  let model = "none";
  const read = getDocReader();
  if (read && !(await admitAiCall(await aiCaller(request.headers, clientIp)))) {
    try {
      const reading = await read({ bytes, mimeType, docType });
      fields = reading.fields;
      model = reading.model;
      reader = "ai";
    } catch (error) {
      logSafe.warn(`Document reading failed [${aiErrorCode(error)}]`);
    }
  }
  // Fallback for samples only: the pre-extracted specimen values, labelled "Simulated OCR".
  const sample = specimen?.documents[docType];
  if (reader === "unavailable" && sample) {
    fields = sample.fields as unknown as ReadFields;
    model = "specimen-json (simulated)";
    reader = "simulated";
  }

  // An upload belongs to no known applicant, so there is nothing to cross-check it against.
  const others: KycExtractedDocData = specimen?.documents ?? {};
  const decision = decideExtraction(docType, fields, others, { lookupGstin: getGstinRecord, lookupUdyam: getUdyamRecord }, process.env.DEMO_TODAY, reader === "ai");
  const masked = maskFields(docType, fields, scrubPii);

  const traceId = crypto.randomUUID();
  let saved = false;
  try {
    const account = await signedInAccount(request.headers);
    if (account) {
      const now = new Date();
      const caseId = await storeCase(account.db, { userId: account.userId, docType, status: decision.status, ruleCodes: decision.ruleCodes, fields: masked, model, now });
      saved = true;
      if (decision.status !== "PASSED") {
        const plain = (text: string) => text.replace(/[.।\s]+$/, "");
        await notify(account.db, {
          id: `ntf_${caseId}_${now.toISOString().slice(0, 10)}_${decision.status}`,
          userId: account.userId,
          kind: decision.status === "NEEDS_REVIEW" ? "kyc_needs_review" : "kyc_failed",
          vars: { reason_en: plain(decision.reason.en), reason_hi: plain(decision.reason.hi), reason_pa: plain(decision.reason.pa) },
          link: "/journey",
          now,
        });
      }
    }
  } catch (error) {
    logSafe.error("Saving a KYC case failed", error);
  }

  const out = extractResponseSchema.safeParse({ ok: true, traceId, docType, reader, ...decision, fields: masked, saved });
  if (!out.success) {
    logSafe.error("kyc extract: response failed its own schema");
    return fail(500, "INTERNAL_ERROR");
  }
  logSafe.request("POST", "/api/kyc/extract", 200, Date.now() - start);
  return jsonResponse(out.data, 200, { [TRACE_HEADER]: traceId });
}
