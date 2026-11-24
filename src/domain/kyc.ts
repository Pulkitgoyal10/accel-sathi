/**
 * Pure domain rules for Smart KYC verification.
 * No I/O, no framework imports.
 * Rule IDs:
 * - KYC_DOC_PRESENT
 * - KYC_GSTIN_REGISTRY
 * - KYC_UDYAM_FORMAT_REGISTRY
 * - KYC_NAME_MATCH
 * - KYC_PINCODE_MATCH
 * - KYC_ADDRESS_FRESH
 * - KYC_ID_VALID
 */

import { isValidGstin, maskGstin } from "./gstin";
import { isValidUdyam, maskUdyam } from "./udyam";

export type KycOverallStatus =
  | "Verified"
  | "Needs your action"
  | "Human review"
  | "Blocked for GST products"
  | "Incomplete";

export type PillStatus =
  | "Valid"
  | "Incomplete"
  | "Needs confirmation"
  | "Failed"
  | "Human review";

export interface I18nText {
  en: string;
  hi: string;
  pa: string;
}

export interface KycDocField {
  value: string;
  confidence: number;
}

export interface KycExtractedDocData {
  gst_certificate?: {
    present: boolean;
    filename?: string | null;
    fields: {
      gstin: KycDocField;
      legalName: KycDocField;
      tradeName: KycDocField;
      constitution?: KycDocField;
      address?: KycDocField;
      pincode: KycDocField;
      registrationDate?: KycDocField;
      type?: KycDocField;
    };
  };
  udyam_certificate?: {
    present: boolean;
    filename?: string | null;
    fields: {
      udyamNumber: KycDocField;
      enterpriseName: KycDocField;
      majorActivity?: KycDocField;
      city?: KycDocField;
      state?: KycDocField;
      registrationDate?: KycDocField;
    };
  };
  signatory_id?: {
    present: boolean;
    filename?: string | null;
    fields: {
      signatoryName: KycDocField;
      designation?: KycDocField;
      forBusiness?: KycDocField;
      idType: KycDocField;
      idNumber: KycDocField;
      validTill: KycDocField;
    };
  };
  address_proof?: {
    present: boolean;
    filename?: string | null;
    fields: {
      issuer: KycDocField;
      consumerNo?: KycDocField;
      billedTo: KycDocField;
      address?: KycDocField;
      pincode: KycDocField;
      billDate: KycDocField;
      amountDue?: KycDocField;
    };
  };
}

export interface SpecimenApplicantRecord {
  applicantId: string;
  tradeName: string;
  documents: KycExtractedDocData;
}

export interface KycDocumentCheckResult {
  docType: "gst_certificate" | "udyam_certificate" | "signatory_id" | "address_proof";
  label: I18nText;
  status: PillStatus;
  maskedValue: string;
  ruleId: string;
  reason: I18nText;
  fix: I18nText | null;
}

export interface KycAuditEntry {
  ruleId: string;
  checkName: string;
  outcome: PillStatus;
  detail: string;
  timestamp: string;
}

export interface KycEvaluationResult {
  applicantId?: string;
  overallStatus: KycOverallStatus;
  statusPill: PillStatus;
  summaryReason: I18nText;
  gstFreeProductsEligible: boolean;
  documentChecks: KycDocumentCheckResult[];
  auditEntries: KycAuditEntry[];
}

export interface RegistryLookupHelpers {
  lookupGstin: (gstin: string) => {
    gstin: string;
    legalName: string;
    tradeName: string;
    status: "Active" | "Cancelled" | "Suspended" | string;
    principalPlaceOfBusiness?: string;
  } | null | undefined;
  lookupUdyam: (udyam: string) => {
    udyamNumber: string;
    enterpriseName: string;
    majorActivity?: string;
  } | null | undefined;
}

export interface KycEvaluationContext {
  bundleNeedsUdyam?: boolean;
  today?: string; // YYYY-MM-DD, defaults to "2026-07-15"
}

export const DEMO_BASELINE_DATE = "2026-07-15";

export const COMMON_BUSINESS_TERMS = new Set([
  "prop", "proprietor", "pvt", "ltd", "private", "limited", "llp", "inc", "co",
  "associates", "enterprises", "services", "group", "agency", "clinic", "dental",
  "care", "salon", "store", "hardware", "tours", "travels", "stays", "hotel",
  "bakers", "bakery", "opticals", "electronics", "insurance", "advisors", "woodcraft",
  "academy", "studio", "fashions", "boutique", "textiles", "packaging", "polymers",
  "sweets", "bake", "house", "legal", "physio"
]);

/**
 * Normalise business or individual name for comparison:
 * lowercase, remove punctuation.
 */
export function normalizeName(raw: string): string {
  if (!raw) return "";
  return raw
    .toLowerCase()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()'"?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Extract core brand tokens by filtering out generic business category/entity words.
 */
export function getBrandTokens(raw: string): string[] {
  const norm = normalizeName(raw);
  return norm
    .split(" ")
    .filter(t => t.length > 1 && !COMMON_BUSINESS_TERMS.has(t));
}

/**
 * Check if two names match with tolerant normalisation
 */
export function namesMatchTolerant(nameA: string, nameB: string): boolean {
  const normA = normalizeName(nameA);
  const normB = normalizeName(nameB);
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  // Check if one contains the other
  if (normA.includes(normB) || normB.includes(normA)) return true;

  // Compare core brand tokens
  const brandA = getBrandTokens(nameA);
  const brandB = getBrandTokens(nameB);

  // If both have brand tokens, check if brand tokens overlap
  if (brandA.length > 0 && brandB.length > 0) {
    const setB = new Set(brandB);
    const brandOverlap = brandA.filter(t => setB.has(t));
    if (brandOverlap.length > 0) return true;
    return false;
  }

  // Fallback to general token overlap
  const tokensA = new Set(normA.split(" ").filter(t => t.length > 2));
  const tokensB = new Set(normB.split(" ").filter(t => t.length > 2));
  let overlapCount = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlapCount++;
  }
  const minTokens = Math.min(tokensA.size, tokensB.size);
  return minTokens > 0 && overlapCount / minTokens >= 0.7;
}

/**
 * Mask an ID number to last 4 characters only
 */
export function maskSignatoryId(id: string): string {
  if (!id) return "••••";
  const trimmed = id.trim();
  if (trimmed.length <= 4) return "••••" + trimmed;
  return "••••••" + trimmed.slice(-4);
}

/**
 * Evaluates specimen KYC documents against domain rules.
 * Pipeline order:
 * 1. Extract & Presence check (KYC_DOC_PRESENT)
 * 2. Format & Registry check (KYC_GSTIN_REGISTRY, KYC_UDYAM_FORMAT_REGISTRY)
 * 3. Cross-document Consistency (KYC_NAME_MATCH, KYC_PINCODE_MATCH)
 * 4. Temporal & Expiry Validity (KYC_ADDRESS_FRESH, KYC_ID_VALID)
 * 5. Overall status determination
 * 6. In-memory audit trail generation
 */
export function evaluateKyc(
  docs: KycExtractedDocData,
  helpers: RegistryLookupHelpers,
  context?: KycEvaluationContext
): KycEvaluationResult {
  const today = context?.today ?? DEMO_BASELINE_DATE;
  const bundleNeedsUdyam = context?.bundleNeedsUdyam ?? false;

  const checks: KycDocumentCheckResult[] = [];
  const audit: KycAuditEntry[] = [];
  const timestamp = `${today}T10:00:00Z`;

  let hasCancelledGstin = false;
  let hasGstinFormatError = false;
  let hasStaleAddress = false;
  let hasMissingUdyam = false;
  let hasNameDiscrepancy = false;
  let hasLowConfidence = false;

  // 1. GST Certificate Check
  const gst = docs.gst_certificate;
  if (!gst || !gst.present || !gst.fields.gstin.value) {
    checks.push({
      docType: "gst_certificate",
      label: { en: "GST Certificate", hi: "जीएसटी प्रमाणपत्र", pa: "ਜੀਐਸਟੀ ਸਰਟੀਫਿਕੇਟ" },
      status: "Incomplete",
      maskedValue: "Not uploaded",
      ruleId: "KYC_DOC_PRESENT",
      reason: {
        en: "GST certificate not provided",
        hi: "जीएसटी प्रमाणपत्र प्रदान नहीं किया गया",
        pa: "ਜੀਐਸਟੀ ਸਰਟੀਫਿਕੇਟ ਨਹੀਂ ਦਿੱਤਾ ਗਿਆ"
      },
      fix: {
        en: "Upload your official GST registration certificate (REG-06).",
        hi: "अपना आधिकारिक जीएसटी पंजीकरण प्रमाणपत्र (REG-06) अपलोड करें।",
        pa: "ਆਪਣਾ ਅਧਿਕਾਰਤ ਜੀਐਸਟੀ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਸਰਟੀਫਿਕੇਟ (REG-06) ਅਪਲੋਡ ਕਰੋ।"
      }
    });
    audit.push({
      ruleId: "KYC_DOC_PRESENT",
      checkName: "GST Certificate Presence",
      outcome: "Incomplete",
      detail: "GST certificate missing from applicant submission",
      timestamp
    });
  } else {
    const rawGstin = gst.fields.gstin.value.trim().toUpperCase();
    const masked = maskGstin(rawGstin);
    const conf = gst.fields.gstin.confidence;

    // Check blur / OCR confidence
    if (conf < 0.6) {
      hasLowConfidence = true;
      checks.push({
        docType: "gst_certificate",
        label: { en: "GST Certificate", hi: "जीएसटी प्रमाणपत्र", pa: "ਜੀਐਸਟੀ ਸਰਟੀਫਿਕੇਟ" },
        status: "Human review",
        maskedValue: masked,
        ruleId: "KYC_DOC_PRESENT",
        reason: {
          en: "Document image is blurred or low resolution (OCR confidence low)",
          hi: "दस्तावेज़ की छवि धुंधली या कम रिज़ॉल्यूशन वाली है (ओसीआर विश्वास कम है)",
          pa: "ਦਸਤਾਵੇਜ਼ ਚਿੱਤਰ ਧੁੰਦਲਾ ਜਾਂ ਘੱਟ ਰੈਜ਼ੋਲਿਊਸ਼ਨ ਵਾਲਾ ਹੈ"
        },
        fix: {
          en: "Simulated: a team member would review your upload within 2 hours, or upload a sharper scan.",
          hi: "सिम्युलेटेड: हमारी टीम 2 घंटे के भीतर इसकी समीक्षा करती, या एक स्पष्ट स्कैन अपलोड करें।",
          pa: "ਸਿਮੂਲੇਟਿਡ: ਸਾਡੀ ਟੀਮ 2 ਘੰਟਿਆਂ ਵਿੱਚ ਸਮੀਖਿਆ ਕਰਦੀ, ਜਾਂ ਇੱਕ ਸਾਫ਼ ਸਕੈਨ ਅਪਲੋਡ ਕਰੋ।"
        }
      });
      audit.push({
        ruleId: "KYC_DOC_PRESENT",
        checkName: "GST Certificate OCR Quality",
        outcome: "Human review",
        detail: `Low OCR confidence (${conf.toFixed(2)}). Blurry document scan detected.`,
        timestamp
      });
    } else if (!isValidGstin(rawGstin)) {
      hasGstinFormatError = true;
      checks.push({
        docType: "gst_certificate",
        label: { en: "GST Certificate", hi: "जीएसटी प्रमाणपत्र", pa: "ਜੀਐਸਟੀ ਸਰਟੀਫਿਕੇਟ" },
        status: "Failed",
        maskedValue: masked,
        ruleId: "KYC_GSTIN_REGISTRY",
        reason: {
          en: "GSTIN format or checksum is invalid (possible scan typo)",
          hi: "जीएसटी नंबर का प्रारूप या चेकसम अमान्य है (संभावित स्कैन टाइपो)",
          pa: "ਜੀਐਸਟੀ ਨੰਬਰ ਫਾਰਮੈਟ ਜਾਂ ਚੈੱਕਸਮ ਅਵੈਧ ਹੈ"
        },
        fix: {
          en: "Check the GSTIN on the certificate or confirm the suggested corrected number.",
          hi: "प्रमाणपत्र पर जीएसटी नंबर जांचें या सुझाए गए सही नंबर की पुष्टि करें।",
          pa: "ਸਰਟੀਫਿਕੇਟ 'ਤੇ ਜੀਐਸਟੀ ਨੰਬਰ ਦੀ ਜਾਂਚ ਕਰੋ ਜਾਂ ਸੁਝਾਏ ਗਏ ਸਹੀ ਨੰਬਰ ਦੀ ਪੁਸ਼ਟੀ ਕਰੋ।"
        }
      });
      audit.push({
        ruleId: "KYC_GSTIN_REGISTRY",
        checkName: "GSTIN Checksum & Format",
        outcome: "Failed",
        detail: `GSTIN ${masked} failed modulo 36 checksum calculation`,
        timestamp
      });
    } else {
      // Registry lookup
      const regRecord = helpers.lookupGstin(rawGstin);
      if (!regRecord) {
        hasGstinFormatError = true;
        checks.push({
          docType: "gst_certificate",
          label: { en: "GST Certificate", hi: "जीएसटी प्रमाणपत्र", pa: "ਜੀਐਸਟੀ ਸਰਟੀਫਿਕੇਟ" },
          status: "Failed",
          maskedValue: masked,
          ruleId: "KYC_GSTIN_REGISTRY",
          reason: {
            en: "GSTIN not found in GST database",
            hi: "जीएसटी डेटाबेस में जीएसटी नंबर नहीं मिला",
            pa: "ਜੀਐਸਟੀ ਡੇਟਾਬੇਸ ਵਿੱਚ ਜੀਐਸਟੀ ਨੰਬਰ ਨਹੀਂ ਮਿਲਿਆ"
          },
          fix: {
            en: "Ensure your GSTIN is active and matches your official registration.",
            hi: "सुनिश्चित करें कि आपका जीएसटी नंबर सक्रिय है और पंजीकरण से मेल खाता है।",
            pa: "ਯਕੀਨੀ ਬਣਾਓ ਕਿ ਤੁਹਾਡਾ ਜੀਐਸਟੀ ਨੰਬਰ ਸਰਗਰਮ ਹੈ।"
          }
        });
        audit.push({
          ruleId: "KYC_GSTIN_REGISTRY",
          checkName: "GSTIN Registry Verification",
          outcome: "Failed",
          detail: `GSTIN ${masked} does not exist in registry`,
          timestamp
        });
      } else if (regRecord.status === "Cancelled" || regRecord.status === "Suspended") {
        hasCancelledGstin = true;
        checks.push({
          docType: "gst_certificate",
          label: { en: "GST Certificate", hi: "जीएसटी प्रमाणपत्र", pa: "ਜੀਐਸਟੀ ਸਰਟੀਫਿਕੇਟ" },
          status: "Failed",
          maskedValue: masked,
          ruleId: "KYC_GSTIN_REGISTRY",
          reason: {
            en: `GSTIN status is ${regRecord.status} in registry`,
            hi: `रजिस्ट्री में जीएसटी स्थिति ${regRecord.status === "Cancelled" ? "रद्द" : "निलंबित"} है`,
            pa: `ਰਜਿਸਟਰੀ ਵਿੱਚ ਜੀਐਸਟੀ ਸਥਿਤੀ ${regRecord.status} ਹੈ`
          },
          fix: {
            en: "GST-dependent products are paused. You can continue with our 15 GST-free products.",
            hi: "जीएसटी-निर्भर उत्पाद रोके गए हैं। आप हमारे 15 जीएसटी-मुक्त उत्पादों के साथ आगे बढ़ सकते हैं।",
            pa: "ਜੀਐਸਟੀ-ਨਿਰਭਰ ਉਤਪਾਦ ਰੋਕੇ ਗਏ ਹਨ। ਤੁਸੀਂ ਸਾਡੇ 15 ਜੀਐਸਟੀ-ਮੁਕਤ ਉਤਪਾਦਾਂ ਨਾਲ ਜਾਰੀ ਰੱਖ ਸਕਦੇ ਹੋ।"
          }
        });
        audit.push({
          ruleId: "KYC_GSTIN_REGISTRY",
          checkName: "GSTIN Registry Status Check",
          outcome: "Failed",
          detail: `GSTIN ${masked} is ${regRecord.status} in GST portal. Pausing GST products.`,
          timestamp
        });
      } else {
        checks.push({
          docType: "gst_certificate",
          label: { en: "GST Certificate", hi: "जीएसटी प्रमाणपत्र", pa: "ਜੀਐਸਟੀ ਸਰਟੀਫਿਕੇਟ" },
          status: "Valid",
          maskedValue: masked,
          ruleId: "KYC_GSTIN_REGISTRY",
          reason: {
            en: "GSTIN active and verified in mock registry",
            hi: "जीएसटी नंबर सक्रिय है और मॉक रजिस्ट्री में सत्यापित है",
            pa: "ਜੀਐਸਟੀ ਨੰਬਰ ਸਰਗਰਮ ਹੈ ਅਤੇ ਮੌਕ ਰਜਿਸਟਰੀ ਵਿੱਚ ਪ੍ਰਮਾਣਿਤ ਹੈ"
          },
          fix: null
        });
        audit.push({
          ruleId: "KYC_GSTIN_REGISTRY",
          checkName: "GSTIN Verification",
          outcome: "Valid",
          detail: `GSTIN ${masked} Active (${regRecord.tradeName})`,
          timestamp
        });
      }
    }
  }

  // 2. Udyam Certificate Check
  const udyam = docs.udyam_certificate;
  if (!udyam || !udyam.present) {
    if (bundleNeedsUdyam) {
      hasMissingUdyam = true;
      checks.push({
        docType: "udyam_certificate",
        label: { en: "Udyam Certificate", hi: "उद्यम प्रमाणपत्र", pa: "ਉਦਯਮ ਸਰਟੀਫਿਕੇਟ" },
        status: "Incomplete",
        maskedValue: "Missing",
        ruleId: "KYC_DOC_PRESENT",
        reason: {
          en: "Udyam certificate is required for the selected bundle",
          hi: "चुने गए बंडल के लिए उद्यम प्रमाणपत्र आवश्यक है",
          pa: "ਚੁਣੇ ਗਏ ਬੰਡਲ ਲਈ ਉਦਯਮ ਸਰਟੀਫਿਕੇਟ ਲਾਜ਼ਮੀ ਹੈ"
        },
        fix: {
          en: "Upload your Udyam Registration Certificate or choose products without Udyam requirement.",
          hi: "अपना उद्यम पंजीकरण प्रमाणपत्र अपलोड करें या बिना उद्यम आवश्यकता वाले उत्पाद चुनें।",
          pa: "ਆਪਣਾ ਉਦਯਮ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਸਰਟੀਫਿਕੇਟ ਅਪਲੋਡ ਕਰੋ ਜਾਂ ਬਿਨਾਂ ਉਦਯਮ ਵਾਲੇ ਉਤਪਾਦ ਚੁਣੋ।"
        }
      });
      audit.push({
        ruleId: "KYC_DOC_PRESENT",
        checkName: "Udyam Document Presence",
        outcome: "Incomplete",
        detail: "Bundle contains Udyam-dependent items but certificate is missing",
        timestamp
      });
    } else {
      // Optional Udyam for non-Udyam bundle
      checks.push({
        docType: "udyam_certificate",
        label: { en: "Udyam Certificate", hi: "उद्यम प्रमाणपत्र", pa: "ਉਦਯਮ ਸਰਟੀਫਿਕੇਟ" },
        status: "Valid",
        maskedValue: "Not required for bundle",
        ruleId: "KYC_DOC_PRESENT",
        reason: {
          en: "Udyam is not required for your selected products",
          hi: "आपके चुने हुए उत्पादों के लिए उद्यम की आवश्यकता नहीं है",
          pa: "ਤੁਹਾਡੇ ਚੁਣੇ ਹੋਏ ਉਤਪਾਦਾਂ ਲਈ ਉਦਯਮ ਦੀ ਲੋੜ ਨਹੀਂ ਹੈ"
        },
        fix: null
      });
      audit.push({
        ruleId: "KYC_DOC_PRESENT",
        checkName: "Udyam Optionality",
        outcome: "Valid",
        detail: "Udyam skipped because chosen products require no MSME registration",
        timestamp
      });
    }
  } else {
    const rawUdyam = udyam.fields.udyamNumber.value.trim().toUpperCase();
    if (!rawUdyam) {
      hasMissingUdyam = true;
      checks.push({
        docType: "udyam_certificate",
        label: { en: "Udyam Certificate", hi: "उद्यम प्रमाणपत्र", pa: "ਉਦਯਮ ਸਰਟੀਫਿਕੇਟ" },
        status: "Incomplete",
        maskedValue: "Blank on document",
        ruleId: "KYC_UDYAM_FORMAT_REGISTRY",
        reason: {
          en: "Udyam registration number is blank on document",
          hi: "दस्तावेज़ पर उद्यम पंजीकरण संख्या रिक्त है",
          pa: "ਦਸਤਾਵੇਜ਼ 'ਤੇ ਉਦਯਮ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਨੰਬਰ ਖਾਲੀ ਹੈ"
        },
        fix: {
          en: "Please upload an official Udyam certificate containing a visible registration number.",
          hi: "कृपया एक आधिकारिक उद्यम प्रमाणपत्र अपलोड करें जिसमें पंजीकरण संख्या दिखाई दे।",
          pa: "ਕਿਰਪਾ ਕਰਕੇ ਇੱਕ ਅਧਿਕਾਰਤ ਉਦਯਮ ਸਰਟੀਫਿਕੇਟ ਅਪਲੋਡ ਕਰੋ।"
        }
      });
      audit.push({
        ruleId: "KYC_UDYAM_FORMAT_REGISTRY",
        checkName: "Udyam Number Format",
        outcome: "Incomplete",
        detail: "Udyam registration number is empty string on specimen certificate",
        timestamp
      });
    } else if (!isValidUdyam(rawUdyam)) {
      hasMissingUdyam = true;
      checks.push({
        docType: "udyam_certificate",
        label: { en: "Udyam Certificate", hi: "उद्यम प्रमाणपत्र", pa: "ਉਦਯਮ ਸਰਟੀਫਿਕੇਟ" },
        status: "Failed",
        maskedValue: maskUdyam(rawUdyam),
        ruleId: "KYC_UDYAM_FORMAT_REGISTRY",
        reason: {
          en: "Udyam number format is invalid",
          hi: "उद्यम संख्या प्रारूप अमान्य है",
          pa: "ਉਦਯਮ ਨੰਬਰ ਫਾਰਮੈਟ ਅਵੈਧ ਹੈ"
        },
        fix: {
          en: "Format must follow UDYAM-XX-00-XXXXXXX.",
          hi: "प्रारूप UDYAM-XX-00-XXXXXXX होना चाहिए।",
          pa: "ਫਾਰਮੈਟ UDYAM-XX-00-XXXXXXX ਹੋਣਾ ਚਾਹੀਦਾ ਹੈ।"
        }
      });
      audit.push({
        ruleId: "KYC_UDYAM_FORMAT_REGISTRY",
        checkName: "Udyam Regex Validation",
        outcome: "Failed",
        detail: `Udyam ${rawUdyam} does not match standard pattern`,
        timestamp
      });
    } else {
      const udyamRecord = helpers.lookupUdyam(rawUdyam);
      if (!udyamRecord) {
        checks.push({
          docType: "udyam_certificate",
          label: { en: "Udyam Certificate", hi: "उद्यम प्रमाणपत्र", pa: "ਉਦਯਮ ਸਰਟੀਫਿਕੇਟ" },
          status: "Needs confirmation",
          maskedValue: maskUdyam(rawUdyam),
          ruleId: "KYC_UDYAM_FORMAT_REGISTRY",
          reason: {
            en: "Udyam number not found in mock MSME registry",
            hi: "मॉक एमएसएमई रजिस्ट्री में उद्यम संख्या नहीं मिली",
            pa: "ਮੌਕ ਐਮਐਸਐਮਈ ਰਜਿਸਟਰੀ ਵਿੱਚ ਉਦਯਮ ਨੰਬਰ ਨਹੀਂ ਮਿਲਿਆ"
          },
          fix: {
            en: "Verify that your enterprise registration is up to date.",
            hi: "सत्यापित करें कि आपका उद्यम पंजीकरण अद्यतित है।",
            pa: "ਜਾਂਚ ਕਰੋ ਕਿ ਤੁਹਾਡਾ ਉਦਯਮ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਅਪਡੇਟ ਹੈ।"
          }
        });
        audit.push({
          ruleId: "KYC_UDYAM_FORMAT_REGISTRY",
          checkName: "Udyam Registry Lookup",
          outcome: "Needs confirmation",
          detail: `Udyam ${maskUdyam(rawUdyam)} format valid but not in registry`,
          timestamp
        });
      } else {
        checks.push({
          docType: "udyam_certificate",
          label: { en: "Udyam Certificate", hi: "उद्यम प्रमाणपत्र", pa: "ਉਦਯਮ ਸਰਟੀਫਿਕੇਟ" },
          status: "Valid",
          maskedValue: maskUdyam(rawUdyam),
          ruleId: "KYC_UDYAM_FORMAT_REGISTRY",
          reason: {
            en: "Udyam verified in MSME portal",
            hi: "एमएसएमई पोर्टल पर उद्यम सत्यापित",
            pa: "ਐਮਐਸਐਮਈ ਪੋਰਟਲ 'ਤੇ ਉਦਯਮ ਪ੍ਰਮਾਣਿਤ"
          },
          fix: null
        });
        audit.push({
          ruleId: "KYC_UDYAM_FORMAT_REGISTRY",
          checkName: "Udyam Verification",
          outcome: "Valid",
          detail: `Udyam ${maskUdyam(rawUdyam)} matched (${udyamRecord.enterpriseName})`,
          timestamp
        });
      }
    }
  }

  // 3. Address Proof Check (KYC_ADDRESS_FRESH & KYC_PINCODE_MATCH)
  const addr = docs.address_proof;
  if (!addr || !addr.present) {
    checks.push({
      docType: "address_proof",
      label: { en: "Address Proof", hi: "पते का प्रमाण", pa: "ਪਤੇ ਦਾ ਸਬੂਤ" },
      status: "Incomplete",
      maskedValue: "Not uploaded",
      ruleId: "KYC_DOC_PRESENT",
      reason: {
        en: "Address proof utility bill missing",
        hi: "पते के प्रमाण का उपयोगिता बिल अनुपलब्ध है",
        pa: "ਪਤੇ ਦੇ ਸਬੂਤ ਦਾ ਉਪਯੋਗਤਾ ਬਿੱਲ ਗੁੰਮ ਹੈ"
      },
      fix: {
        en: "Upload an electricity or landline bill from the past 90 days.",
        hi: "पिछले 90 दिनों का बिजली या लैंडलाइन बिल अपलोड करें।",
        pa: "ਪਿਛਲੇ 90 ਦਿਨਾਂ ਦਾ ਬਿਜਲੀ ਦਾ ਬਿੱਲ ਅਪਲੋਡ ਕਰੋ।"
      }
    });
    audit.push({
      ruleId: "KYC_DOC_PRESENT",
      checkName: "Address Proof Presence",
      outcome: "Incomplete",
      detail: "Address proof missing",
      timestamp
    });
  } else {
    const billDate = addr.fields.billDate.value.trim();
    const billTime = new Date(billDate).getTime();
    const todayTime = new Date(today).getTime();
    const diffDays = Math.floor((todayTime - billTime) / (1000 * 60 * 60 * 24));

    if (diffDays > 90) {
      hasStaleAddress = true;
      checks.push({
        docType: "address_proof",
        label: { en: "Address Proof", hi: "पते का प्रमाण", pa: "ਪਤੇ ਦਾ ਸਬੂਤ" },
        status: "Failed",
        maskedValue: `Bill date: ${billDate}`,
        ruleId: "KYC_ADDRESS_FRESH",
        reason: {
          en: `Address proof is ${diffDays} days old (exceeds 90-day limit)`,
          hi: `पते का प्रमाण ${diffDays} दिन पुराना है (90 दिनों की सीमा से अधिक)`,
          pa: `ਪਤੇ ਦਾ ਸਬੂਤ ${diffDays} ਦਿਨ ਪੁਰਾਣਾ ਹੈ (90 ਦਿਨਾਂ ਦੀ ਸੀਮਾ ਤੋਂ ਵੱਧ)`
        },
        fix: {
          en: "Please upload an electricity or utility bill issued within the last 90 days.",
          hi: "कृपया पिछले 90 दिनों के भीतर जारी किया गया बिजली या उपयोगिता बिल अपलोड करें।",
          pa: "ਕਿਰਪਾ ਕਰਕੇ ਪਿਛਲੇ 90 ਦਿਨਾਂ ਵਿੱਚ ਜਾਰੀ ਕੀਤਾ ਗਿਆ ਬਿਜਲੀ ਦਾ ਬਿੱਲ ਅਪਲੋਡ ਕਰੋ।"
        }
      });
      audit.push({
        ruleId: "KYC_ADDRESS_FRESH",
        checkName: "Address Proof Freshness",
        outcome: "Failed",
        detail: `Bill date ${billDate} is ${diffDays} days older than baseline ${today} (> 90 days)`,
        timestamp
      });
    } else {
      // Pincode match check
      const addrPin = addr.fields.pincode.value.trim();
      const gstPin = gst?.fields.pincode.value.trim() ?? "";
      if (gstPin && addrPin && gstPin !== addrPin) {
        checks.push({
          docType: "address_proof",
          label: { en: "Address Proof", hi: "पते का प्रमाण", pa: "ਪਤੇ ਦਾ ਸਬੂਤ" },
          status: "Needs confirmation",
          maskedValue: `PIN ${addrPin}`,
          ruleId: "KYC_PINCODE_MATCH",
          reason: {
            en: `Pincode on bill (${addrPin}) differs from GST certificate (${gstPin})`,
            hi: `बिल पर पिनकोड (${addrPin}) जीएसटी प्रमाणपत्र (${gstPin}) से भिन्न है`,
            pa: `ਬਿੱਲ 'ਤੇ ਪਿੰਨ ਕੋਡ (${addrPin}) ਜੀਐਸਟੀ ਸਰਟੀਫਿਕੇਟ (${gstPin}) ਤੋਂ ਵੱਖਰਾ ਹੈ`
          },
          fix: {
            en: "Confirm installation site address matches your operational premises.",
            hi: "पुष्टि करें कि इंस्टॉलेशन स्थल का पता आपके संचालन परिसर से मेल खाता है।",
            pa: "ਪੁਸ਼ਟੀ ਕਰੋ ਕਿ ਇੰਸਟਾਲੇਸ਼ਨ ਪਤਾ ਤੁਹਾਡੇ ਕਾਰੋਬਾਰੀ ਅਹਾਤੇ ਨਾਲ ਮੇਲ ਖਾਂਦਾ ਹੈ।"
          }
        });
        audit.push({
          ruleId: "KYC_PINCODE_MATCH",
          checkName: "Pincode Agreement Check",
          outcome: "Needs confirmation",
          detail: `Address proof PIN ${addrPin} differs from GST certificate PIN ${gstPin}`,
          timestamp
        });
      } else {
        checks.push({
          docType: "address_proof",
          label: { en: "Address Proof", hi: "पते का प्रमाण", pa: "ਪਤੇ ਦਾ ਸਬੂਤ" },
          status: "Valid",
          maskedValue: `PIN ${addrPin || "verified"}`,
          ruleId: "KYC_ADDRESS_FRESH",
          reason: {
            en: `Address bill is fresh (${diffDays >= 0 ? diffDays : 0} days old) and pincode matches`,
            hi: `पते का बिल ताज़ा है (${diffDays >= 0 ? diffDays : 0} दिन पुराना) और पिनकोड मेल खाता है`,
            pa: `ਪਤੇ ਦਾ ਬਿੱਲ ਨਵਾਂ ਹੈ ਅਤੇ ਪਿੰਨ ਕੋਡ ਮੇਲ ਖਾਂਦਾ ਹੈ`
          },
          fix: null
        });
        audit.push({
          ruleId: "KYC_ADDRESS_FRESH",
          checkName: "Address Proof Freshness & Pincode",
          outcome: "Valid",
          detail: `Bill dated ${billDate} is within 90 days; PIN ${addrPin} matches premises`,
          timestamp
        });
      }
    }
  }

  // 4. Signatory ID Check (KYC_ID_VALID)
  const sig = docs.signatory_id;
  if (!sig || !sig.present) {
    checks.push({
      docType: "signatory_id",
      label: { en: "Signatory ID", hi: "हस्ताक्षरकर्ता पहचान", pa: "ਹਸਤਾਖਰਕਰਤਾ ਪਛਾਣ" },
      status: "Incomplete",
      maskedValue: "Not uploaded",
      ruleId: "KYC_DOC_PRESENT",
      reason: {
        en: "Authorised signatory ID missing",
        hi: "अधिकृत हस्ताक्षरकर्ता पहचान अनुपलब्ध है",
        pa: "ਅਧਿਕਾਰਤ ਹਸਤਾਖਰਕਰਤਾ ਪਛਾਣ ਗੁੰਮ ਹੈ"
      },
      fix: {
        en: "Upload an official government photo ID of the authorised signatory.",
        hi: "अधिकृत हस्ताक्षरकर्ता का आधिकारिक सरकारी फोटो पहचान पत्र अपलोड करें।",
        pa: "ਅਧਿਕਾਰਤ ਹਸਤਾਖਰਕਰਤਾ ਦਾ ਸਰਕਾਰੀ ਫੋਟੋ ਸ਼ਨਾਖਤੀ ਕਾਰਡ ਅਪਲੋਡ ਕਰੋ।"
      }
    });
    audit.push({
      ruleId: "KYC_DOC_PRESENT",
      checkName: "Signatory ID Presence",
      outcome: "Incomplete",
      detail: "Authorised signatory ID card not provided",
      timestamp
    });
  } else {
    const rawId = sig.fields.idNumber.value.trim();
    const maskedId = maskSignatoryId(rawId);
    const validTill = sig.fields.validTill.value.trim();
    const isExpired = validTill && new Date(validTill).getTime() < new Date(today).getTime();

    if (isExpired) {
      checks.push({
        docType: "signatory_id",
        label: { en: "Signatory ID", hi: "हस्ताक्षरकर्ता पहचान", pa: "ਹਸਤਾਖਰਕਰਤਾ ਪਛਾਣ" },
        status: "Failed",
        maskedValue: maskedId,
        ruleId: "KYC_ID_VALID",
        reason: {
          en: `Signatory ID expired on ${validTill}`,
          hi: `हस्ताक्षरकर्ता पहचान पत्र ${validTill} को समाप्त हो गया`,
          pa: `ਹਸਤਾਖਰਕਰਤਾ ਸ਼ਨਾਖਤੀ ਕਾਰਡ ${validTill} ਨੂੰ ਖਤਮ ਹੋ ਗਿਆ`
        },
        fix: {
          en: "Upload an unexpired photo ID.",
          hi: "एक गैर-समाप्त फोटो पहचान पत्र अपलोड करें।",
          pa: "ਇੱਕ ਵੈਧ ਫੋਟੋ ਸ਼ਨਾਖਤੀ ਕਾਰਡ ਅਪਲੋਡ ਕਰੋ।"
        }
      });
      audit.push({
        ruleId: "KYC_ID_VALID",
        checkName: "Signatory ID Expiry Check",
        outcome: "Failed",
        detail: `ID ${maskedId} expired on ${validTill}`,
        timestamp
      });
    } else {
      checks.push({
        docType: "signatory_id",
        label: { en: "Signatory ID", hi: "हस्ताक्षरकर्ता पहचान", pa: "ਹਸਤਾਖਰਕਰਤਾ ਪਛਾਣ" },
        status: "Valid",
        maskedValue: maskedId,
        ruleId: "KYC_ID_VALID",
        reason: {
          en: `ID verified and valid until ${validTill}`,
          hi: `पहचान सत्यापित और ${validTill} तक वैध`,
          pa: `ਸ਼ਨਾਖਤੀ ਕਾਰਡ ਪ੍ਰਮਾਣਿਤ ਅਤੇ ${validTill} ਤੱਕ ਵੈਧ`
        },
        fix: null
      });
      audit.push({
        ruleId: "KYC_ID_VALID",
        checkName: "Signatory ID Expiry & Masking",
        outcome: "Valid",
        detail: `Signatory ${sig.fields.signatoryName.value} ID ending in ${rawId.slice(-4)} valid`,
        timestamp
      });
    }
  }

  // 5. Cross-Document Name Match Check (KYC_NAME_MATCH)
  const gstTrade = gst?.fields.tradeName.value ?? "";
  const gstLegal = gst?.fields.legalName.value ?? "";
  const udyamEnt = udyam?.fields.enterpriseName.value ?? "";
  const sigName = sig?.fields.signatoryName.value ?? "";

  // Check name discrepancy between legal name and trade name on GST cert (e.g. K07 "Shri Physio Clinic" vs "Neelgiri Physio Clinic")
  if (gstLegal && gstTrade) {
    const isProp = gstLegal.includes("Prop.");
    if (isProp) {
      // In proprietorships, legal name often has "Person Name (Prop. Trade Name)"
      const propMatch = gstLegal.match(/Prop\.?\s*([^\)]+)/i);
      if (propMatch && propMatch[1]) {
        const statedTrade = propMatch[1].trim();
        if (!namesMatchTolerant(statedTrade, gstTrade)) {
          hasNameDiscrepancy = true;
          audit.push({
            ruleId: "KYC_NAME_MATCH",
            checkName: "GST Legal vs Trade Name Agreement",
            outcome: "Human review",
            detail: `Stated trade name "${statedTrade}" in legal string does not match certificate trade name "${gstTrade}"`,
            timestamp
          });
        }
      }
    }
  }

  // Cross check with Udyam if present
  if (udyamEnt && gstTrade && !namesMatchTolerant(udyamEnt, gstTrade)) {
    hasNameDiscrepancy = true;
    audit.push({
      ruleId: "KYC_NAME_MATCH",
      checkName: "GST Trade vs Udyam Enterprise Match",
      outcome: "Human review",
      detail: `Udyam enterprise "${udyamEnt}" does not match GST trade "${gstTrade}"`,
      timestamp
    });
  }

  // Cross check signatory name with proprietor name if proprietorship
  if (sigName && gstLegal && gstLegal.includes("Prop.")) {
    const ownerNameMatch = gstLegal.split(/\(Prop/i)[0].trim();
    if (!namesMatchTolerant(sigName, ownerNameMatch)) {
      hasNameDiscrepancy = true;
      audit.push({
        ruleId: "KYC_NAME_MATCH",
        checkName: "Signatory vs Proprietor Name Agreement",
        outcome: "Human review",
        detail: `Signatory name "${sigName}" differs from proprietor name "${ownerNameMatch}"`,
        timestamp
      });
    }
  }

  if (hasNameDiscrepancy) {
    // Locate the check or add audit
    // Rule in AGENTS.md: Differences become "Human review", never an automatic fail.
    // Update any matching check to reflect Human review if not failed
    const gstCheck = checks.find(c => c.docType === "gst_certificate");
    if (gstCheck && gstCheck.status === "Valid") {
      gstCheck.status = "Human review";
      gstCheck.ruleId = "KYC_NAME_MATCH";
      gstCheck.reason = {
        en: "Business name difference detected across documents. Simulated: a person would verify within 2 hours.",
        hi: "दस्तावेज़ों में व्यावसायिक नाम का अंतर मिला। सिम्युलेटेड: 2 घंटे में एक अधिकारी जांच करता।",
        pa: "ਦਸਤਾਵੇਜ਼ਾਂ ਵਿੱਚ ਵਪਾਰਕ ਨਾਮ ਦਾ ਫਰਕ ਪਾਇਆ ਗਿਆ। ਸਿਮੂਲੇਟਿਡ: 2 ਘੰਟਿਆਂ ਵਿੱਚ ਸਮੀਖਿਆ ਹੁੰਦੀ।"
      };
      gstCheck.fix = {
        en: "Our advisor will verify the trade name variation during onboarding callback.",
        hi: "हमारे सलाहकार ऑनबोर्डिंग कॉलबैक के दौरान व्यापार नाम की भिन्नता की जांच करेंगे।",
        pa: "ਸਾਡੇ ਸਲਾਹਕਾਰ ਕਾਲਬੈਕ ਦੌਰਾਨ ਨਾਮ ਦੀ ਤਸਦੀਕ ਕਰਨਗੇ।"
      };
    }
  }

  // 6. Overall Status Determination
  let overallStatus: KycOverallStatus = "Verified";
  let statusPill: PillStatus = "Valid";
  let summaryReason: I18nText = {
    en: "All documents verified and cross-checked successfully.",
    hi: "सभी दस्तावेज़ सफलतापूर्वक सत्यापित और क्रॉस-चेक किए गए।",
    pa: "ਸਾਰੇ ਦਸਤਾਵੇਜ਼ ਸਫਲਤਾਪੂਰਵਕ ਪ੍ਰਮਾਣਿਤ ਅਤੇ ਜਾਂਚੇ ਗਏ।"
  };

  if (hasCancelledGstin) {
    overallStatus = "Blocked for GST products";
    statusPill = "Failed";
    summaryReason = {
      en: "GSTIN is Cancelled/Suspended. GST-dependent products are paused while 15 GST-free products remain active.",
      hi: "जीएसटी नंबर रद्द/निलंबित है। जीएसटी उत्पाद रोके गए हैं, जबकि 15 जीएसटी-मुक्त उत्पाद सक्रिय हैं।",
      pa: "ਜੀਐਸਟੀ ਨੰਬਰ ਰੱਦ ਹੈ। ਜੀਐਸਟੀ ਉਤਪਾਦ ਰੋਕੇ ਗਏ ਹਨ, ਜਦੋਂ ਕਿ 15 ਜੀਐਸਟੀ-ਮੁਕਤ ਉਤਪਾਦ ਸਰਗਰਮ ਹਨ।"
    };
  } else if (hasMissingUdyam) {
    overallStatus = "Incomplete";
    statusPill = "Incomplete";
    summaryReason = {
      en: "Udyam registration is incomplete or missing. Required for selected bundle.",
      hi: "उद्यम पंजीकरण अपूर्ण या अनुपलब्ध है। चुने गए बंडल के लिए आवश्यक।",
      pa: "ਉਦਯਮ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਅਧੂਰੀ ਜਾਂ ਗੁੰਮ ਹੈ। ਚੁਣੇ ਗਏ ਬੰਡਲ ਲਈ ਲਾਜ਼ਮੀ।"
    };
  } else if (hasStaleAddress) {
    overallStatus = "Needs your action";
    statusPill = "Failed";
    summaryReason = {
      en: "Address proof is older than 90 days. Please provide a recent utility bill.",
      hi: "पते का प्रमाण 90 दिनों से अधिक पुराना है। कृपया एक हालिया उपयोगिता बिल प्रदान करें।",
      pa: "ਪਤੇ ਦਾ ਸਬੂਤ 90 ਦਿਨਾਂ ਤੋਂ ਪੁਰਾਣਾ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਇੱਕ ਨਵਾਂ ਬਿੱਲ ਪ੍ਰਦਾਨ ਕਰੋ।"
    };
  } else if (hasGstinFormatError) {
    overallStatus = "Needs your action";
    statusPill = "Failed";
    summaryReason = {
      en: "GSTIN format or checksum mismatch. Please re-enter or check certificate number.",
      hi: "जीएसटी नंबर प्रारूप या चेकसम बेमेल है। कृपया पुनः दर्ज करें या प्रमाणपत्र नंबर जांचें।",
      pa: "ਜੀਐਸਟੀ ਨੰਬਰ ਫਾਰਮੈਟ ਜਾਂ ਚੈੱਕਸਮ ਬੇਮੇਲ ਹੈ।"
    };
  } else if (hasNameDiscrepancy || hasLowConfidence) {
    overallStatus = "Human review";
    statusPill = "Human review";
    summaryReason = {
      en: "Simulated: a person would check this within 2 hours. Your order is not blocked.",
      hi: "सिम्युलेटेड: एक अधिकारी 2 घंटे के भीतर इसकी समीक्षा करता। आपका ऑर्डर रुका नहीं है।",
      pa: "ਸਿਮੂਲੇਟਿਡ: ਇੱਕ ਅਧਿਕਾਰੀ 2 ਘੰਟਿਆਂ ਦੇ ਅੰਦਰ ਇਸਦੀ ਸਮੀਖਿਆ ਕਰਦਾ। ਤੁਹਾਡਾ ਆਰਡਰ ਰੁਕਿਆ ਨਹੀਂ ਹੈ।"
    };
  }

  return {
    overallStatus,
    statusPill,
    summaryReason,
    gstFreeProductsEligible: true, // Always eligible for 15 GST-free products
    documentChecks: checks,
    auditEntries: audit
  };
}
