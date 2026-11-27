/**
 * Pure rules around document reading (V7a). A reader (a vision model, or the pre-extracted
 * specimen file) only supplies field values with a confidence. This module gates and masks them,
 * and the existing checks in ./kyc.ts decide. A reader never sets a status.
 */
import { evaluateKyc, maskSignatoryId, type I18nText, type KycExtractedDocData, type RegistryLookupHelpers } from "./kyc";
import { isValidGstin, maskGstin } from "./gstin";
import { isValidUdyam, maskUdyam } from "./udyam";

export const DOC_TYPES = ["gst_certificate", "udyam_certificate", "address_proof", "signatory_id"] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const MIN_CONFIDENCE = 0.6;

export const DOC_FIELDS: Record<DocType, { all: readonly string[]; required: readonly string[] }> = {
  gst_certificate: { all: ["gstin", "legalName", "tradeName", "address", "pincode"], required: ["gstin", "tradeName", "pincode"] },
  udyam_certificate: { all: ["udyamNumber", "enterpriseName", "majorActivity", "city"], required: ["udyamNumber", "enterpriseName"] },
  address_proof: { all: ["issuer", "billedTo", "address", "pincode", "billDate"], required: ["pincode", "billDate"] },
  signatory_id: { all: ["signatoryName", "idType", "idNumber", "validTill"], required: ["idNumber", "validTill"] },
};

export interface ReadField {
  value: string;
  confidence: number;
}
export type ReadFields = Record<string, ReadField>;

export type ExtractionStatus = "PASSED" | "NEEDS_REVIEW" | "FAILED";

const DATE_FIELDS = new Set(["billDate", "validTill"]);
const isIsoDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** Required fields that are missing, unsure or not readable as what they must be. */
export function unsureFields(docType: DocType, fields: ReadFields): string[] {
  return DOC_FIELDS[docType].required.filter((name) => {
    const f = fields[name];
    if (!f || !f.value.trim() || !(f.confidence >= MIN_CONFIDENCE)) return true;
    return DATE_FIELDS.has(name) && !isIsoDate(f.value.trim());
  });
}

/** "Neha Banerjee" -> "N••• B•••". Used for legal, owner and signatory names. */
export function maskPersonName(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean)
    .map((w) => `${Array.from(w)[0]}•••`)
    .join(" ");
}

/** `clean` removes identifiers from text that is shown as it is (business name, city and the like). */
export function maskField(name: string, value: string, clean: (text: string) => string): string {
  const v = value.trim();
  if (!v) return "";
  switch (name) {
    case "gstin":
      return isValidGstin(v.toUpperCase()) || v.length === 15 ? maskGstin(v.toUpperCase()) : "•••••";
    case "udyamNumber":
      return isValidUdyam(v.toUpperCase()) ? maskUdyam(v) : "•••••";
    case "idNumber":
      return maskSignatoryId(v);
    case "legalName":
    case "signatoryName":
    case "billedTo":
      return maskPersonName(v);
    case "address":
      return "•••••";
    case "pincode":
      return /^\d{6}$/.test(v) ? v : "•••••";
    case "billDate":
    case "validTill":
      return isIsoDate(v) ? v : "•••••";
    default:
      return clean(v).slice(0, 80);
  }
}

export interface MaskedField {
  name: string;
  value: string;
  confidence: number;
}

export function maskFields(docType: DocType, fields: ReadFields, clean: (text: string) => string): MaskedField[] {
  return DOC_FIELDS[docType].all.flatMap((name) => {
    const f = fields[name];
    const value = f ? maskField(name, f.value, clean) : "";
    return value ? [{ name, value, confidence: Math.min(1, Math.max(0, f.confidence)) }] : [];
  });
}

export interface ExtractionDecision {
  status: ExtractionStatus;
  ruleCodes: string[];
  reason: I18nText;
  fix: I18nText | null;
}

const UNSURE: ExtractionDecision = {
  status: "NEEDS_REVIEW",
  ruleCodes: ["KYC_DOC_PRESENT"],
  reason: {
    en: "Some details could not be read clearly, so nothing was guessed. A person needs to check this document.",
    hi: "कुछ जानकारी साफ़ नहीं पढ़ी जा सकी, इसलिए कोई अनुमान नहीं लगाया गया। किसी व्यक्ति को यह दस्तावेज़ जाँचना होगा।",
    pa: "ਕੁਝ ਜਾਣਕਾਰੀ ਸਾਫ਼ ਨਹੀਂ ਪੜ੍ਹੀ ਜਾ ਸਕੀ, ਇਸ ਲਈ ਕੋਈ ਅੰਦਾਜ਼ਾ ਨਹੀਂ ਲਾਇਆ ਗਿਆ। ਕਿਸੇ ਵਿਅਕਤੀ ਨੂੰ ਇਹ ਦਸਤਾਵੇਜ਼ ਜਾਂਚਣਾ ਪਵੇਗਾ।",
  },
  fix: {
    en: "Upload a sharper, straight copy of the document.",
    hi: "दस्तावेज़ की साफ़ और सीधी प्रति अपलोड करें।",
    pa: "ਦਸਤਾਵੇਜ਼ ਦੀ ਸਾਫ਼ ਤੇ ਸਿੱਧੀ ਕਾਪੀ ਅਪਲੋਡ ਕਰੋ।",
  },
};

const NAME_MISMATCH: Pick<ExtractionDecision, "reason" | "fix"> = {
  reason: {
    en: "The name does not match across documents, so it was sent for human review.",
    hi: "दस्तावेज़ों में नाम मेल नहीं खाता, इसलिए इसे मानवीय जाँच के लिए भेजा गया।",
    pa: "ਦਸਤਾਵੇਜ਼ਾਂ ਵਿੱਚ ਨਾਮ ਮੇਲ ਨਹੀਂ ਖਾਂਦਾ, ਇਸ ਲਈ ਇਸਨੂੰ ਮਨੁੱਖੀ ਜਾਂਚ ਲਈ ਭੇਜਿਆ ਗਿਆ।",
  },
  fix: {
    en: "A reviewer compares the names. A document that shows your trade name helps.",
    hi: "समीक्षक नामों का मिलान करते हैं। आपका व्यापार नाम दिखाने वाला दस्तावेज़ मदद करेगा।",
    pa: "ਸਮੀਖਿਅਕ ਨਾਮ ਮਿਲਾਉਂਦੇ ਹਨ। ਤੁਹਾਡਾ ਵਪਾਰਕ ਨਾਮ ਦਿਖਾਉਂਦਾ ਦਸਤਾਵੇਜ਼ ਮਦਦ ਕਰੇਗਾ।",
  },
};

const MISREAD: ExtractionDecision = {
  status: "NEEDS_REVIEW",
  ruleCodes: ["KYC_DOC_PRESENT"],
  reason: {
    en: "The number that was read does not pass its format check. It may be a reading error, so a person needs to check it.",
    hi: "पढ़ा गया नंबर अपने प्रारूप की जाँच में सही नहीं उतरा। यह पढ़ने की गलती हो सकती है, इसलिए किसी व्यक्ति को इसे जाँचना होगा।",
    pa: "ਪੜ੍ਹਿਆ ਗਿਆ ਨੰਬਰ ਆਪਣੀ ਫਾਰਮੈਟ ਜਾਂਚ ਵਿੱਚ ਠੀਕ ਨਹੀਂ ਨਿਕਲਿਆ। ਇਹ ਪੜ੍ਹਨ ਦੀ ਗਲਤੀ ਹੋ ਸਕਦੀ ਹੈ, ਇਸ ਲਈ ਕਿਸੇ ਵਿਅਕਤੀ ਨੂੰ ਇਸਨੂੰ ਜਾਂਚਣਾ ਪਵੇਗਾ।",
  },
  fix: UNSURE.fix,
};

/** A vision model can be sure of a character it got wrong (letter O or zero), so its confidence is not enough. */
function misread(docType: DocType, fields: ReadFields): boolean {
  if (docType === "gst_certificate") return !isValidGstin(fields.gstin.value.trim().toUpperCase());
  if (docType === "udyam_certificate") return !isValidUdyam(fields.udyamNumber.value.trim().toUpperCase());
  return false;
}

/** Which name cross-checks in ./kyc.ts involve each document. */
const NAME_CHECKS: Record<DocType, RegExp | null> = {
  gst_certificate: /GST|Proprietor/,
  udyam_certificate: /Udyam Enterprise/,
  signatory_id: /Signatory vs Proprietor/,
  address_proof: null,
};

/**
 * Decides one document. `others` are the rest of the same applicant's documents, when known, so the
 * cross-document rules can run.
 */
export function decideExtraction(
  docType: DocType,
  fields: ReadFields,
  others: KycExtractedDocData,
  helpers: RegistryLookupHelpers,
  today?: string,
  /** True when a model read the picture just now, so a wrong character is possible. */
  machineRead = false
): ExtractionDecision {
  if (unsureFields(docType, fields).length > 0) return UNSURE;
  if (machineRead && misread(docType, fields)) return MISREAD;

  const all = Object.fromEntries(DOC_FIELDS[docType].all.map((n) => [n, fields[n] ?? { value: "", confidence: 0 }]));
  const docs = { ...others, [docType]: { present: true, fields: all } } as KycExtractedDocData;
  const result = evaluateKyc(docs, helpers, { today });
  const check = result.documentChecks.find((c) => c.docType === docType);
  if (!check) return UNSURE;

  const status: ExtractionStatus =
    check.status === "Valid" ? "PASSED" : check.status === "Failed" || check.status === "Incomplete" ? "FAILED" : "NEEDS_REVIEW";

  const pattern = NAME_CHECKS[docType];
  const mismatch = !!pattern && result.auditEntries.some((a) => a.ruleId === "KYC_NAME_MATCH" && pattern.test(a.checkName));
  if (mismatch && status !== "FAILED") return { status: "NEEDS_REVIEW", ruleCodes: ["KYC_NAME_MATCH"], ...NAME_MISMATCH };

  return { status, ruleCodes: [check.ruleId], reason: check.reason, fix: check.fix };
}
