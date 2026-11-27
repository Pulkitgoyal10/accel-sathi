"use client";

import { openAskSathi } from "@/components/ask/askStore";
import React, { useState, useEffect, useTransition } from "react";
import Image from "next/image";
import { useLocale } from "@/context/LocaleContext";
import { Pill, type PillVariant } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { HandoffModal } from "./HandoffModal";
import { DocReader } from "./DocReader";
import type { KycEvaluationResult, PillStatus } from "@/domain/kyc";
import {
  FileText,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Building2,
  FileCheck,
  ExternalLink,
  Lock,
  ArrowRight,
  ArrowLeft,
  X,
  Sparkles,
  PhoneCall
} from "lucide-react";

interface Step4KycProps {
  initialApplicantId?: string;
  bundleNeedsUdyam?: boolean;
  onProceed: (kycSummary: {
    applicantId: string;
    tradeName: string;
    consentToken: string;
    overallStatus: string;
    isEsignComplete: boolean;
  }) => void;
  onBack: () => void;
}

const SPECIMEN_APPLICANTS = [
  { id: "K01", name: "Vindhya Tours", tag: "Cancelled GST" },
  { id: "K02", name: "Harmony Dental", tag: "Rotated Scan" },
  { id: "K03", name: "Ganesh Woodcraft", tag: "Clean / Valid" },
  { id: "K04", name: "Saffron Dental", tag: "Blurry Scan" },
  { id: "K05", name: "Balaji Realty", tag: "No Udyam" },
  { id: "K06", name: "Saffron Unisex", tag: "GST Typo" },
  { id: "K07", name: "Neelgiri Clinic", tag: "Name Diff" },
  { id: "K08", name: "Green Leaf", tag: "Clean / Valid" },
  { id: "K09", name: "Kaveri Insurance", tag: "Clean / Valid" },
  { id: "K10", name: "Kaveri Stays", tag: "Clean / Valid" },
  { id: "K11", name: "Trinity Bake", tag: "Stale Bill" },
  { id: "K12", name: "Star Electronics", tag: "Clean / Valid" },
];

const DOC_KEYS: Array<{
  type: "gst_certificate" | "udyam_certificate" | "address_proof" | "signatory_id";
  i18nKey: string;
  fallbackTitle: string;
}> = [
  { type: "gst_certificate", i18nKey: "step4_kyc.doc_gst", fallbackTitle: "GST Registration Certificate" },
  { type: "udyam_certificate", i18nKey: "step4_kyc.doc_udyam", fallbackTitle: "Udyam Certificate" },
  { type: "address_proof", i18nKey: "step4_kyc.doc_address", fallbackTitle: "Electricity Bill / Address Proof" },
  { type: "signatory_id", i18nKey: "step4_kyc.doc_signatory", fallbackTitle: "Authorised Signatory ID" },
];

function toPillVariant(status?: string): PillVariant {
  if (!status) return "simulated";
  const lower = status.toLowerCase().replace(/\s+/g, "_");
  if (
    lower === "valid" ||
    lower === "incomplete" ||
    lower === "needs_confirmation" ||
    lower === "failed" ||
    lower === "human_review" ||
    lower === "simulated"
  ) {
    return lower as PillVariant;
  }
  return "simulated";
}

export function Step4Kyc({
  initialApplicantId = "K03",
  bundleNeedsUdyam = false,
  onProceed,
  onBack
}: Step4KycProps) {
  const { locale, t } = useLocale();
  const [, startTransition] = useTransition();

  // Consent Screen State
  const [hasConsented, setHasConsented] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return !!sessionStorage.getItem("accel_sathi_consent_token");
    }
    return false;
  });

  const [consentCheckboxes, setConsentCheckboxes] = useState({
    eligibility: false,
    delivery: false,
    regulatory: false
  });

  const [consentToken, setConsentToken] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return sessionStorage.getItem("accel_sathi_consent_token") || "";
    }
    return "";
  });

  const [isSubmittingConsent, setIsSubmittingConsent] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  // Specimen Verification State
  const [selectedApplicant, setSelectedApplicant] = useState<string>(initialApplicantId);
  const [isLoadingSpecimen, setIsLoadingSpecimen] = useState<boolean>(false);
  const [evalResult, setEvalResult] = useState<KycEvaluationResult | null>(null);
  const [tradeName, setTradeName] = useState<string>("");
  const [scanProgress, setScanProgress] = useState<number>(0);

  // Modals
  const [previewDoc, setPreviewDoc] = useState<{ url: string; title: string } | null>(null);
  const [isEsignModalOpen, setIsEsignModalOpen] = useState<boolean>(false);
  const [esignName, setEsignName] = useState<string>("");
  const [esignConfirmed, setEsignConfirmed] = useState<boolean>(false);
  const [isEsignComplete, setIsEsignComplete] = useState<boolean>(false);
  const [isHandoffOpen, setIsHandoffOpen] = useState<boolean>(false);
  const [digilockerVerified, setDigilockerVerified] = useState<boolean>(false);

  // Load specimen data whenever selectedApplicant changes (if consented)
  useEffect(() => {
    if (!hasConsented) return;

    let isMounted = true;
    setIsLoadingSpecimen(true);
    setScanProgress(20);

    const timer1 = setTimeout(() => {
      if (isMounted) setScanProgress(60);
    }, 200);

    const timer2 = setTimeout(() => {
      if (isMounted) setScanProgress(90);
    }, 450);

    fetch("/api/kyc/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        applicantId: selectedApplicant,
        bundleNeedsUdyam
      })
    })
      .then((res) => res.json())
      .then((data) => {
        if (!isMounted) return;
        setScanProgress(100);
        setTimeout(() => {
          if (!isMounted) return;
          setIsLoadingSpecimen(false);
          if (data.ok) {
            setEvalResult(data);
            setTradeName(data.tradeName || "");
            // Pre-fill e-sign name with signatory
            const sigCheck = data.documentChecks?.find(
              (c: { docType: string }) => c.docType === "signatory_id"
            );
            if (sigCheck && !esignName) {
              setEsignName(data.tradeName?.split(" ")[0] || "Authorized Signatory");
            }
          }
        }, 150);
      })
      .catch(() => {
        if (isMounted) {
          setIsLoadingSpecimen(false);
        }
      });

    return () => {
      isMounted = false;
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedApplicant, hasConsented, bundleNeedsUdyam]);

  // Handle Consent Submission
  async function handleAcceptConsent() {
    setIsSubmittingConsent(true);
    setConsentError(null);

    try {
      const res = await fetch("/api/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purposes: ["advisor", "kyc", "order_tracking"],
          checkboxes: {
            advisor: consentCheckboxes.eligibility,
            kyc: consentCheckboxes.delivery,
            order_tracking: consentCheckboxes.regulatory
          },
          language: locale === "hi" || locale === "pa" ? locale : "en"
        })
      });

      const data = await res.json();
      const token = data.consentToken || data.token;
      if (res.ok && token) {
        setConsentToken(token);
        if (typeof window !== "undefined") {
          sessionStorage.setItem("accel_sathi_consent_token", token);
        }
        startTransition(() => {
          setHasConsented(true);
        });
      } else {
        setConsentError(data.message || data.error || t("step4_kyc.consentFailed"));
      }
    } catch {
      setConsentError(t("step4_kyc.networkError"));
    } finally {
      setIsSubmittingConsent(false);
    }
  }

  // Handle DigiLocker Fast-Track
  function handleDigilockerFastTrack() {
    setDigilockerVerified(true);
    if (evalResult) {
      setEvalResult({
        ...evalResult,
        overallStatus: "Verified",
        statusPill: "Valid",
        summaryReason: {
          en: "All 4 documents instantly verified through DigiLocker repository.",
          hi: "डिजिलॉकर रिपॉजिटरी के माध्यम से सभी 4 दस्तावेज़ तुरंत सत्यापित किए गए।",
          pa: "ਡਿਜੀਲੌਕਰ ਰਿਪੋਜ਼ਟਰੀ ਰਾਹੀਂ ਸਾਰੇ 4 ਦਸਤਾਵੇਜ਼ ਤੁਰੰਤ ਤਸਦੀਕ ਕੀਤੇ ਗਏ।"
        },
        documentChecks: evalResult.documentChecks.map((c) => ({
          ...c,
          status: "Valid" as PillStatus,
          reason: {
            en: "Verified directly from issuing government portal via DigiLocker",
            hi: "डिजिलॉकर के माध्यम से सीधे सरकारी पोर्टल से सत्यापित",
            pa: "ਡਿਜੀਲੌਕਰ ਰਾਹੀਂ ਸਿੱਧੇ ਸਰਕਾਰੀ ਪੋਰਟਲ ਤੋਂ ਤਸਦੀਕ"
          },
          fix: null
        }))
      });
    }
  }

  // Handle Final Proceed to Step 5
  function handleProceedNext() {
    if (!consentToken) return;
    onProceed({
      applicantId: selectedApplicant,
      tradeName: tradeName || "Demo Business",
      consentToken,
      overallStatus: evalResult?.overallStatus || "Verified",
      isEsignComplete
    });
  }

  const allPurposesChecked =
    consentCheckboxes.eligibility &&
    consentCheckboxes.delivery &&
    consentCheckboxes.regulatory;

  // ───────────────────────────────────────────────────────────────────────────
  // VIEW 1: CONSENT SCREEN
  // ───────────────────────────────────────────────────────────────────────────
  if (!hasConsented) {
    return (
      <div className="w-full max-w-xl mx-auto space-y-5 animate-in fade-in duration-300">
        <div className="bg-white rounded-2xl border border-[#E3E6EC] p-5 sm:p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <span className="p-2 rounded-xl bg-[#FDECEF] text-[#E4002B]">
              <Lock className="w-5 h-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-[#0F1A2E]">
                  {t("step4_kyc.consent_title")}
                </h2>
                <Pill variant="simulated" label="DPDP 2023" />
              </div>
              <p className="text-xs text-[#5B6475]">
                {t("step4_kyc.consent_subtitle")}
              </p>
            </div>
          </div>

          <div className="my-4 p-3.5 rounded-xl bg-[#F4F5F8] border border-[#E3E6EC] space-y-2">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#12805C] shrink-0 mt-0.5" />
              <p className="text-xs text-[#0F1A2E] leading-relaxed">
                <strong className="font-semibold text-[#0F1A2E]">{t("step4_kyc.principleForget")} </strong>
                {t("step4_kyc.retention_note")}
              </p>
            </div>
            <p className="text-[11px] text-[#5B6475] pl-6 leading-relaxed">
              {t("step4_kyc.withdraw_note")}
            </p>
          </div>

          {/* Purpose Checkboxes */}
          <div className="space-y-3.5 my-5">
            <label className="flex items-start gap-3 p-3 rounded-xl border border-[#E3E6EC] hover:bg-[#F9FAFB] cursor-pointer transition-colors">
              <input
                type="checkbox"
                id="consent-eligibility"
                checked={consentCheckboxes.eligibility}
                onChange={(e) =>
                  setConsentCheckboxes((prev) => ({
                    ...prev,
                    eligibility: e.target.checked
                  }))
                }
                className="w-5 h-5 mt-0.5 rounded border-[#E3E6EC] text-[#E4002B] focus:ring-[#E4002B] accent-[#E4002B]"
              />
              <div className="text-xs text-[#0F1A2E]">
                <strong className="block font-semibold mb-0.5 text-[#0F1A2E]">
                  {t("step4_kyc.purposeTitle", { n: 1, name: t("step4_kyc.purposeName_eligibility") })}
                </strong>
                <span className="text-[#5B6475]">
                  {t("step4_kyc.purpose_eligibility")}
                </span>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-xl border border-[#E3E6EC] hover:bg-[#F9FAFB] cursor-pointer transition-colors">
              <input
                type="checkbox"
                id="consent-delivery"
                checked={consentCheckboxes.delivery}
                onChange={(e) =>
                  setConsentCheckboxes((prev) => ({
                    ...prev,
                    delivery: e.target.checked
                  }))
                }
                className="w-5 h-5 mt-0.5 rounded border-[#E3E6EC] text-[#E4002B] focus:ring-[#E4002B] accent-[#E4002B]"
              />
              <div className="text-xs text-[#0F1A2E]">
                <strong className="block font-semibold mb-0.5 text-[#0F1A2E]">
                  {t("step4_kyc.purposeTitle", { n: 2, name: t("step4_kyc.purposeName_delivery") })}
                </strong>
                <span className="text-[#5B6475]">
                  {t("step4_kyc.purpose_delivery")}
                </span>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-xl border border-[#E3E6EC] hover:bg-[#F9FAFB] cursor-pointer transition-colors">
              <input
                type="checkbox"
                id="consent-regulatory"
                checked={consentCheckboxes.regulatory}
                onChange={(e) =>
                  setConsentCheckboxes((prev) => ({
                    ...prev,
                    regulatory: e.target.checked
                  }))
                }
                className="w-5 h-5 mt-0.5 rounded border-[#E3E6EC] text-[#E4002B] focus:ring-[#E4002B] accent-[#E4002B]"
              />
              <div className="text-xs text-[#0F1A2E]">
                <strong className="block font-semibold mb-0.5 text-[#0F1A2E]">
                  {t("step4_kyc.purposeTitle", { n: 3, name: t("step4_kyc.purposeName_regulatory") })}
                </strong>
                <span className="text-[#5B6475]">
                  {t("step4_kyc.purpose_regulatory")}
                </span>
              </div>
            </label>
          </div>

          {consentError && (
            <div className="p-3 mb-4 rounded-xl bg-[#FDECEF] border border-[#E4002B]/20 text-xs text-[#E4002B]">
              {consentError}
            </div>
          )}

          <div className="pt-2 flex flex-col gap-2.5">
            <Button
              id="btn-agree-consent"
              variant="primary"
              size="lg"
              className="w-full text-base font-bold shadow-md bg-[#E4002B] hover:bg-[#C62828] text-white"
              disabled={!allPurposesChecked || isSubmittingConsent}
              onClick={handleAcceptConsent}
            >
              {isSubmittingConsent ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  {t("step4_kyc.issuingToken")}
                </span>
              ) : (
                <span className="flex items-center justify-center gap-2">
                  {t("step4_kyc.btn_agree")}
                  <ArrowRight className="w-4 h-4" />
                </span>
              )}
            </Button>

            <Button
              variant="outline"
              size="md"
              onClick={onBack}
              className="w-full text-xs text-[#5B6475]"
            >
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              {t("step4_kyc.btn_back_quote")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // VIEW 2: SPECIMEN APPLICANT & SMART KYC WORKBENCH
  // ───────────────────────────────────────────────────────────────────────────
  return (
    <div className="w-full max-w-xl mx-auto space-y-4 animate-in fade-in duration-300">
      {/* Specimen Applicant Selector */}
      <div className="bg-white rounded-2xl border border-[#E3E6EC] p-4 sm:p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div>
            <h2 className="text-base font-bold text-[#0F1A2E] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#E4002B]" />
              {t("step4_kyc.specimen_title")}
            </h2>
            <p className="text-xs text-[#5B6475]">
              {t("step4_kyc.specimen_subtitle")}
            </p>
          </div>
          <Pill variant="simulated" label={t("common.simulatedTag")} />
        </div>

        {/* Applicant Chips */}
        <div tabIndex={0} role="region" aria-label={t("step4_kyc.specimenListAria")} className="flex gap-2 overflow-x-auto pb-2 pt-2 scrollbar-none -mx-1 px-1">
          {SPECIMEN_APPLICANTS.map((app) => {
            const isSelected = selectedApplicant === app.id;
            return (
              <button
                key={app.id}
                id={`specimen-btn-${app.id}`}
                onClick={() => {
                  setSelectedApplicant(app.id);
                  setDigilockerVerified(false);
                }}
                className={`shrink-0 text-left px-3 py-2 rounded-xl border text-xs font-medium transition-all min-h-[44px] flex flex-col justify-center ${
                  isSelected
                    ? "bg-[#0F1A2E] text-white border-[#0F1A2E] shadow-sm scale-102"
                    : "bg-[#F4F5F8] text-[#0F1A2E] border-[#E3E6EC] hover:bg-white"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="font-bold">{app.id}</span>
                  <span className="truncate max-w-[100px]">{app.name}</span>
                </div>
                <div
                  className={`text-[10px] mt-0.5 ${
                    isSelected ? "text-white/80" : "text-[#5B6475]"
                  }`}
                >
                  {app.tag}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <DocReader sampleId={selectedApplicant} consentToken={consentToken} />

      {/* Simulated Document Scanning Progress */}
      {isLoadingSpecimen ? (
        <div className="bg-white rounded-2xl border border-[#E3E6EC] p-6 text-center shadow-sm space-y-3 animate-in fade-in">
          <div className="w-10 h-10 mx-auto rounded-full bg-[#FDECEF] text-[#E4002B] flex items-center justify-center">
            <Sparkles className="w-5 h-5 animate-spin" />
          </div>
          <div>
            <p className="text-xs font-bold text-[#0F1A2E]">
              {t("step4_kyc.reading_docs")}
            </p>
            <p className="text-[11px] text-[#5B6475] mt-0.5">
              {t("step4_kyc.scanningLine", { id: selectedApplicant })}
            </p>
          </div>
          <div className="w-full bg-[#F4F5F8] h-2 rounded-full overflow-hidden max-w-xs mx-auto">
            <div
              className="bg-[#E4002B] h-full transition-all duration-300 rounded-full"
              style={{ width: `${scanProgress}%` }}
            />
          </div>
        </div>
      ) : evalResult ? (
        <>
          {/* Document Thumbnails Preview Strip */}
          <div className="bg-white rounded-2xl border border-[#E3E6EC] p-3.5 sm:p-4 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-[#0F1A2E]">
                {t("step4_kyc.docsExtracted", { count: DOC_KEYS.length })}
              </span>
              <span className="text-[11px] text-[#5B6475]">
                {t("step4_kyc.tapToInspect")}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {DOC_KEYS.map((docDef) => {
                const docUrl = `/api/specimen/${selectedApplicant}/${docDef.type}`;
                const isPresent =
                  selectedApplicant !== "K05" || docDef.type !== "udyam_certificate";

                return (
                  <button
                    key={docDef.type}
                    type="button"
                    disabled={!isPresent}
                    onClick={() => {
                      if (isPresent) {
                        setPreviewDoc({
                          url: docUrl,
                          title: t(docDef.i18nKey) || docDef.fallbackTitle
                        });
                      }
                    }}
                    className={`group relative rounded-xl border overflow-hidden p-1 bg-[#F4F5F8] text-left transition-all ${
                      isPresent
                        ? "border-[#E3E6EC] hover:border-[#0F1A2E] hover:shadow-xs cursor-pointer"
                        : "border-dashed border-[#E3E6EC] opacity-60 cursor-not-allowed"
                    }`}
                  >
                    <div className="aspect-3/4 rounded-lg overflow-hidden bg-white relative flex items-center justify-center border border-[#E3E6EC]/60">
                      {isPresent ? (
                        <>
                          <Image
                            src={docUrl}
                            alt={docDef.fallbackTitle}
                            fill
                            sizes="120px"
                            className="object-cover group-hover:scale-105 transition-transform"
                            unoptimized
                          />
                          <div className="absolute inset-0 bg-black/10 group-hover:bg-transparent transition-colors" />
                          <div className="absolute bottom-1 right-1 p-1 rounded-md bg-white/90 text-[#0F1A2E] shadow-xs">
                            <ExternalLink className="w-2.5 h-2.5" />
                          </div>
                        </>
                      ) : (
                        <div className="text-center p-2 text-[#5B6475]">
                          <FileText className="w-5 h-5 mx-auto mb-1 opacity-50" />
                          <span className="text-[9px] font-semibold block">{t("step4_kyc.docMissing")}</span>
                        </div>
                      )}
                    </div>
                    <p className="text-[10px] font-medium text-[#0F1A2E] truncate mt-1 text-center">
                      {docDef.type === "gst_certificate"
                        ? t("step4_kyc.thumb_gst")
                        : docDef.type === "udyam_certificate"
                        ? t("step4_kyc.thumb_udyam")
                        : docDef.type === "address_proof"
                        ? t("step4_kyc.thumb_address")
                        : t("step4_kyc.thumb_signatory")}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Overall Outcome Banner */}
          <div
            className={`rounded-2xl border p-4 shadow-xs transition-colors ${
              evalResult.overallStatus === "Verified"
                ? "bg-[#F0FDF4] border-[#12805C]/30 text-[#12805C]"
                : evalResult.overallStatus === "Human review"
                ? "bg-[#FFFBEB] border-[#B7791F]/30 text-[#B7791F]"
                : evalResult.overallStatus === "Blocked for GST products"
                ? "bg-[#EFF6FF] border-[#1E40AF]/30 text-[#1E40AF]"
                : "bg-[#FDECEF] border-[#E4002B]/30 text-[#E4002B]"
            }`}
          >
            <div className="flex items-start gap-3">
              {evalResult.overallStatus === "Verified" ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#12805C]" />
              ) : evalResult.overallStatus === "Human review" ? (
                <Clock className="w-5 h-5 shrink-0 mt-0.5 text-[#B7791F]" />
              ) : (
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm text-[#0F1A2E]">
                    {evalResult.overallStatus === "Verified"
                      ? t("step4_kyc.statusVerified")
                      : evalResult.overallStatus === "Human review"
                      ? <>{t("step4_kyc.statusHumanReview", { hours: 2 })} <Pill variant="simulated">{t("common.simulatedTag")}</Pill></>
                      : evalResult.overallStatus === "Blocked for GST products"
                      ? t("step4_kyc.statusGstCancelled")
                      : t("step4_kyc.statusAction")}
                  </h3>
                  <Pill variant={toPillVariant(evalResult.statusPill)} label={evalResult.statusPill} />
                </div>
                <p className="text-[#5B6475] mt-1 leading-relaxed">
                  {evalResult.summaryReason[locale] || evalResult.summaryReason.en}
                </p>

                {evalResult.overallStatus === "Blocked for GST products" && (
                  <div className="mt-2.5 p-2 rounded-xl bg-white/80 border border-[#1E40AF]/20 text-[11px] text-[#1E40AF]">
                    <strong className="font-bold">{t("step4_kyc.gstFreeLabel")} </strong>
                    15 out of 25 products do not require GST registration. You can still proceed without interruption.
                  </div>
                )}

                {evalResult.overallStatus === "Human review" && (
                  <div className="mt-3 flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIsHandoffOpen(true)}
                      className="text-xs bg-white border-[#B7791F]/40 text-[#B7791F] hover:bg-[#FFFBEB]"
                    >
                      <PhoneCall className="w-3.5 h-3.5 mr-1.5" />
                      {t("step4_kyc.btn_request_callback")}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {evalResult.overallStatus !== "Verified" && (
            <Button
              type="button"
              variant="outline"
              className="w-full min-h-[44px] text-sm"
              data-testid="s4-ask-sathi"
              onClick={() =>
                openAskSathi({
                  context: {
                    page: "kyc",
                    ruleIds: Array.from(new Set(evalResult.documentChecks.filter((c) => c.status !== "Valid").map((c) => c.ruleId))).slice(0, 8),
                  },
                  send: t("ask.whyFailed"),
                })
              }
            >
              {t("ask.whyFailed")}
            </Button>
          )}

          {/* Document Checks List */}
          <div className="bg-white rounded-2xl border border-[#E3E6EC] divide-y divide-[#E3E6EC] overflow-hidden shadow-sm">
            <div className="p-3 bg-[#F4F5F8] flex items-center justify-between">
              <span className="text-xs font-bold text-[#0F1A2E]">
                {t("step4_kyc.rulesTitle")}
              </span>
              <span className="text-[11px] text-[#5B6475]">
                {t("step4_kyc.checksCount", { count: evalResult.documentChecks.length })}
              </span>
            </div>

            {evalResult.documentChecks.map((chk) => (
              <div key={chk.docType} className="p-3.5 sm:p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileCheck className="w-4 h-4 text-[#5B6475]" />
                    <span className="text-xs font-bold text-[#0F1A2E]">
                      {chk.label[locale] || chk.label.en}
                    </span>
                  </div>
                  <Pill variant={toPillVariant(chk.status)} label={chk.status} />
                </div>

                <div className="flex items-center justify-between text-xs text-[#5B6475]">
                  <span>{t("step4_kyc.maskedId")}</span>
                  <span className="font-mono font-semibold text-[#0F1A2E]">
                    {chk.maskedValue}
                  </span>
                </div>

                <p className="text-xs text-[#5B6475] leading-relaxed">
                  {chk.reason[locale] || chk.reason.en}
                </p>

                {chk.fix && (
                  <div className="mt-1 p-2 rounded-xl bg-[#FDECEF] border border-[#E4002B]/20 text-[11px] text-[#E4002B]">
                    <strong>{t("step4_kyc.fixLabel")} </strong>
                    {chk.fix[locale] || chk.fix.en}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* DigiLocker and e-Sign Simulation Action Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Button
              variant="outline"
              size="md"
              onClick={handleDigilockerFastTrack}
              disabled={digilockerVerified}
              className={`text-xs font-semibold border ${
                digilockerVerified
                  ? "bg-[#F0FDF4] border-[#12805C] text-[#12805C]"
                  : "bg-white border-[#E3E6EC] text-[#0F1A2E] hover:bg-[#F9FAFB]"
              }`}
            >
              <ShieldCheck className="w-4 h-4 mr-1.5 text-[#12805C]" />
              {digilockerVerified ? t("step4_kyc.digilockerDone") : t("step4_kyc.btn_digilocker")}
            </Button>

            <Button
              variant="outline"
              size="md"
              onClick={() => setIsEsignModalOpen(true)}
              className={`text-xs font-semibold border ${
                isEsignComplete
                  ? "bg-[#F0FDF4] border-[#12805C] text-[#12805C]"
                  : "bg-white border-[#E3E6EC] text-[#0F1A2E] hover:bg-[#F9FAFB]"
              }`}
            >
              <FileCheck className="w-4 h-4 mr-1.5 text-[#E4002B]" />
              {isEsignComplete ? t("step4_kyc.esignDone") : t("step4_kyc.btn_esign")}
            </Button>
          </div>

          {/* Navigation Controls */}
          <div className="pt-2 flex flex-col gap-2.5">
            <Button
              id="btn-proceed-step5"
              variant="primary"
              size="lg"
              onClick={handleProceedNext}
              disabled={
                evalResult.overallStatus === "Blocked for GST products" ||
                evalResult.overallStatus === "Incomplete" ||
                (evalResult.overallStatus === "Needs your action" && !digilockerVerified)
              }
              className="w-full text-base font-bold shadow-md bg-[#E4002B] hover:bg-[#C62828] text-white disabled:bg-[#E3E6EC] disabled:text-[#5B6475]"
            >
              <span className="flex items-center justify-center gap-2">
                {t("step4_kyc.btn_proceed_step5")}
                <ArrowRight className="w-4 h-4" />
              </span>
            </Button>

            <Button
              variant="outline"
              size="md"
              onClick={onBack}
              className="w-full text-xs text-[#5B6475]"
            >
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              {t("step4_kyc.btn_back_quote")}
            </Button>
          </div>
        </>
      ) : null}

      {/* Document Preview Modal */}
      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 animate-in fade-in"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl flex flex-col max-h-[90dvh]">
            <div className="p-3.5 bg-[#0F1A2E] text-white flex items-center justify-between">
              <span className="text-xs font-bold truncate">{previewDoc.title}</span>
              <button
                onClick={() => setPreviewDoc(null)}
                className="p-1 rounded-lg hover:bg-white/10 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1 bg-[#F4F5F8] flex items-center justify-center">
              <div className="relative w-full aspect-3/4 max-w-xs shadow-md rounded-xl overflow-hidden bg-white">
                <Image
                  src={previewDoc.url}
                  alt={previewDoc.title}
                  fill
                  className="object-contain"
                  unoptimized
                />
              </div>
            </div>
            <div className="p-3 bg-white border-t border-[#E3E6EC] text-right">
              <Button size="sm" variant="primary" onClick={() => setPreviewDoc(null)}>
                {t("step4_kyc.closePreview")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Aadhaar e-Sign Modal */}
      {isEsignModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 animate-in fade-in"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-[#FDECEF] text-[#E4002B]">
                  <FileCheck className="w-4 h-4" />
                </span>
                <h3 className="font-bold text-sm text-[#0F1A2E]">
                  {t("step4_kyc.esign_modal_title")}
                </h3>
              </div>
              <button
                onClick={() => setIsEsignModalOpen(false)}
                className="p-1 text-[#5B6475] hover:text-[#0F1A2E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#5B6475]">
              {t("step4_kyc.esign_modal_desc")}
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#0F1A2E] mb-1">
                  {t("step4_kyc.signatoryLabel")}
                </label>
                <input
                  type="text"
                  value={esignName}
                  onChange={(e) => setEsignName(e.target.value)}
                  placeholder={t("step4_kyc.esign_placeholder")}
                  className="w-full h-11 px-3 rounded-xl border border-[#E3E6EC] text-xs font-medium text-[#0F1A2E] focus:outline-none focus:ring-2 focus:ring-[#E4002B]"
                />
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={esignConfirmed}
                  onChange={(e) => setEsignConfirmed(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-[#E3E6EC] text-[#E4002B] focus:ring-[#E4002B] accent-[#E4002B]"
                />
                <span className="text-xs text-[#5B6475]">
                  {t("step4_kyc.esign_checkbox")}
                </span>
              </label>
            </div>

            <div className="flex gap-2 pt-2">
              <Button
                variant="outline"
                size="md"
                onClick={() => setIsEsignModalOpen(false)}
                className="flex-1 text-xs"
              >
                {t("common.cancel")}
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={!esignName.trim() || !esignConfirmed}
                onClick={() => {
                  setIsEsignComplete(true);
                  setIsEsignModalOpen(false);
                }}
                className="flex-1 text-xs font-bold bg-[#E4002B] text-white hover:bg-[#C62828]"
              >
                {t("step4_kyc.esign_submit")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Human Handoff Modal */}
      <HandoffModal
        isOpen={isHandoffOpen}
        onClose={() => setIsHandoffOpen(false)}
      />
    </div>
  );
}
