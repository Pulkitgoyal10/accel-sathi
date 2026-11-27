"use client";

import React, { useState, useRef, useEffect } from "react";
import { useLocale } from "@/context/LocaleContext";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { LanguageSwitch } from "@/components/ui/LanguageSwitch";
import {
  Mic,
  MicOff,
  Sparkles,
  Bot,
  Clock,
  Check,
} from "lucide-react";
import type { AddonCandidate } from "@/domain/bundle";
import type { BundleResult } from "@/domain/bundle";
import type { QuoteResult } from "@/domain/quote";
import type { BusinessProfile } from "@/domain/eligibility";
import { speechLang, sanitizeVoiceTranscript } from "@/domain/voice";
import { openAskSathi } from "@/components/ask/askStore";
import { MessageCircle } from "lucide-react";

export interface AdvisorAnswers {
  businessType?: string;
  segment?: string;
  employeeCount?: number;
  numSites?: number;
  needsCategories?: string[];
  currentSetup?: string;
  monthlySpend?: number;
  freeText?: string;
}

export interface AdvisorResultPayload {
  profile: BusinessProfile & {
    businessType?: string;
    needsCategories?: string[];
    currentSetup?: string | null;
  };
  bundle: BundleResult;
  quote: QuoteResult;
  explanation: string;
  source: "ai" | "template";
  templateReason?: string;
  /** Random per-request ID linking this quote to a server log line of rule codes. */
  traceId?: string;
  /** Signed quote (2 h). /api/order recomputes the price from it; the client never sends a price. */
  quoteToken?: string;
  /** One-tap add-ons from catalogue slots, with what R_DEP would add alongside. */
  addons?: AddonCandidate[];
}

interface Step2AdvisorProps {
  initialAnswers?: AdvisorAnswers;
  /** Products the user added on /products; they are sent with the advisor request. */
  pickedProducts?: { productId: string; productName: string }[];
  onProceedToQuote: (result: AdvisorResultPayload) => void;
  onBack: () => void;
  onHandoffClick: () => void;
  /** Called whenever an answer changes, so the journey can keep them when the visitor goes back. */
  onAnswersChange?: (answers: AdvisorAnswers) => void;
}

// Minimal browser speech recognition interface to avoid any
interface IWindowWithSpeech extends Window {
  SpeechRecognition?: new () => ISpeechRecognitionInstance;
  webkitSpeechRecognition?: new () => ISpeechRecognitionInstance;
}

interface ISpeechAlternative {
  transcript: string;
}

interface ISpeechResult {
  0?: ISpeechAlternative;
  isFinal?: boolean;
  length: number;
}

interface ISpeechEvent {
  results: ArrayLike<ISpeechResult>;
}

interface ISpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: ISpeechEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

/** Check if Web Speech API is available (SSR-safe) */
function isSpeechSupported(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as unknown as IWindowWithSpeech;
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

type VoiceState = "idle" | "listening" | "processing" | "error";

export function Step2Advisor({
  initialAnswers = {},
  pickedProducts = [],
  onProceedToQuote,
  onBack,
  onHandoffClick,
  onAnswersChange,
}: Step2AdvisorProps) {
  const { locale, t } = useLocale();
  const formatInr = (n: number) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

  // Selected chip answers
  const [businessType, setBusinessType] = useState<string>(initialAnswers.businessType || "micro");
  const [employeeCount, setEmployeeCount] = useState<number>(initialAnswers.employeeCount || 2);
  const [numSites, setNumSites] = useState<number>(initialAnswers.numSites || 1);
  const [needs, setNeeds] = useState<string[]>(
    initialAnswers.needsCategories && initialAnswers.needsCategories.length > 0
      ? initialAnswers.needsCategories
      : ["connectivity"]
  );
  const [currentInternet, setCurrentInternet] = useState<string>(initialAnswers.currentSetup || "none");
  const [spend, setSpend] = useState<number>(initialAnswers.monthlySpend || 1500);

  // Free text & speech input
  const [freeText, setFreeText] = useState(initialAnswers.freeText || "");
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [voiceError, setVoiceError] = useState<string>("");
  const [privacyNoticeVisible, setPrivacyNoticeVisible] = useState(false);
  const recognitionRef = useRef<ISpeechRecognitionInstance | null>(null);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Report answers upward (E1): going back and forward must keep them.
  useEffect(() => {
    onAnswersChange?.({
      businessType,
      segment: initialAnswers.segment,
      employeeCount,
      numSites,
      needsCategories: needs,
      currentSetup: currentInternet,
      monthlySpend: spend,
      freeText,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessType, employeeCount, numSites, needs, currentInternet, spend, freeText]);

  // Loading & generation state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [sourceTag, setSourceTag] = useState<"ai" | "template">("template");

  // Determine speech support once on client (SSR-safe)
  const speechSupported = typeof window !== "undefined" ? isSpeechSupported() : false;

  function getVoiceErrorMessage(errorCode: string): string {
    const key = `voice.error.${errorCode}` as Parameters<typeof t>[0];
    // Try to get specific message; fall back to unsupported message
    const msg = t(key);
    return msg !== key ? msg : t("voice.error.service-not-allowed" as Parameters<typeof t>[0]);
  }

  function startVoiceRecognition() {
    if (!isSpeechSupported()) return;
    const win = window as unknown as IWindowWithSpeech;
    const SpeechClass = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechClass) return;

    // Create a new instance on each button click (required for some browsers)
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* ignore */ }
    }
    const recognition = new SpeechClass();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = speechLang(locale);

    recognition.onresult = (event) => {
      let finalTranscript = "";
      let interimTranscript = "";
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (result[0]) {
          if (result.isFinal) {
            finalTranscript += result[0].transcript;
          } else {
            interimTranscript += result[0].transcript;
          }
        }
      }
      const transcript = finalTranscript || interimTranscript;
      if (transcript) {
        setFreeText((prev) => {
          const combined = prev ? `${prev} ${transcript}` : transcript;
          return sanitizeVoiceTranscript(combined);
        });
      }
      if (finalTranscript) {
        setVoiceState("idle");
        if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
      }
    };

    recognition.onerror = (event) => {
      const errorMsg = getVoiceErrorMessage(event.error || "service-not-allowed");
      setVoiceError(errorMsg);
      setVoiceState("error");
      if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
    };

    recognition.onend = () => {
      setVoiceState((prev) => (prev === "listening" ? "idle" : prev));
      if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
    };

    recognitionRef.current = recognition;
    setVoiceError("");
    setPrivacyNoticeVisible(true);
    setVoiceState("listening");

    try {
      recognition.start();
      // Auto-stop after 15 seconds
      stopTimerRef.current = setTimeout(() => {
        recognition.stop();
        setVoiceState("idle");
      }, 15000);
    } catch {
      setVoiceState("error");
      setVoiceError(getVoiceErrorMessage("service-not-allowed"));
    }
  }

  function stopVoiceRecognition() {
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* ignore */ }
    }
    if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
    setVoiceState("idle");
  }

  function toggleSpeechRecognition() {
    if (voiceState === "listening") {
      stopVoiceRecognition();
    } else {
      startVoiceRecognition();
    }
  }

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
    };
  }, []);


  function toggleNeed(category: string) {
    setNeeds((prev) =>
      prev.includes(category)
        ? prev.filter((c) => c !== category)
        : [...prev, category]
    );
  }

  // Submit to /api/advisor
  async function handleSubmitAdvisor(overrideText?: string) {
    setIsAnalyzing(true);
    const textToSend = overrideText !== undefined ? overrideText : freeText;

    try {
      const payload = {
        text: textToSend.trim().length > 0 ? textToSend : undefined,
        answers: {
          businessType,
          segment: businessType,
          employees: employeeCount,
          employeeCount,
          sites: numSites,
          numSites,
          needs,
          needsCategories: needs,
          currentSetup: currentInternet,
          monthlySpend: spend,
          ...(pickedProducts.length > 0 ? { pickedProductIds: pickedProducts.map((p) => p.productId) } : {}),
        },
        language: locale,
      };

      const res = await fetch("/api/advisor", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.ok) {
        setSourceTag(data.source);
        onProceedToQuote(data);
      } else {
        alert(data.message || t("advisorUi.errorQuote"));
      }
    } catch {
      alert(t("advisorUi.errorNetwork"));
    } finally {
      setIsAnalyzing(false);
    }
  }

  return (
    <div className="w-full max-w-2xl mx-auto animate-fade-in pb-20 md:pb-6">
      {/* Top Header & Language Bar */}
      <div className="bg-white rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 sm:p-5 shadow-sm mb-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[var(--color-brand-tint)] text-[var(--color-brand)] flex items-center justify-center font-bold">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[var(--color-ink)] flex items-center gap-1.5">
                <span>{t("advisorUi.title", { app: t("common.appName") })}</span>
                <Pill variant="simulated" className="text-[10px]">
                  {sourceTag === "ai" ? t("common.sourceAi") : t("common.sourceTemplate")}
                </Pill>
              </h2>
              <p className="text-xs text-[var(--color-muted)] flex items-center gap-1">
                <Clock className="w-3 h-3" />
                <span>{t("advisorUi.takesTime", { minutes: 1 })}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LanguageSwitch />
          </div>
        </div>

        {/* Free text / Speech input */}
        <div className="mt-3 pt-3 border-t border-[var(--color-border)]">
          <p className="text-xs font-semibold text-[var(--color-ink)]">{t("ask.s2Title")}</p>
          <p className="mb-2 text-xs text-[var(--color-muted)]">{t("ask.s2Body")}</p>
          <Button
            type="button"
            variant="outline"
            className="w-full min-h-[44px] text-sm"
            data-testid="s2-ask-sathi"
            onClick={() => openAskSathi({ context: { page: "advisor" } })}
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            {t("tabbar.ask")}
          </Button>
          {/* The earlier one-box advisor stays as the fallback. */}
          <details className="mt-2" data-testid="basic-advisor">
          <summary className="flex min-h-[44px] cursor-pointer items-center text-xs font-semibold text-[var(--color-muted)]">
            {t("ask.basicAdvisor")}
          </summary>
          <label htmlFor="freetext-input" className="block text-xs font-semibold text-[var(--color-ink)] mb-1.5">
            {t("advisorQuestions.q6_free_text_title")}
          </label>
          <div className="flex gap-2">
            <input
              id="freetext-input"
              type="text"
              value={freeText}
              onChange={(e) => setFreeText(e.target.value)}
              placeholder={t("advisorQuestions.q6_free_text_placeholder")}
              className="flex-1 text-sm rounded-xl border border-[var(--color-border)] px-3.5 py-2.5 bg-white text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-brand)] focus:ring-1 focus:ring-[var(--color-brand)]"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSubmitAdvisor();
                }
              }}
            />

            {speechSupported ? (
              <button
                type="button"
                onClick={toggleSpeechRecognition}
                aria-label={voiceState === "listening" ? t("advisorUi.micStop") : t("advisorUi.micStart")}
                title={voiceState === "listening" ? t("advisorUi.micStop") : t("advisorUi.micStartTitle")}
                className={`p-2.5 rounded-xl border flex items-center justify-center transition-colors min-h-[44px] min-w-[44px] ${
                  voiceState === "listening"
                    ? "bg-red-500 text-white border-red-600 animate-pulse"
                    : "bg-[var(--color-background)] border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                }`}
              >
                {voiceState === "listening" ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            ) : (
              <button
                type="button"
                disabled
                title={t("voice.unsupported" as Parameters<typeof t>[0])}
                className="p-2.5 rounded-xl border flex items-center justify-center min-h-[44px] min-w-[44px] bg-[var(--color-background)] border-[var(--color-border)] text-[var(--color-muted)] opacity-40 cursor-not-allowed"
              >
                <Mic className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* aria-live region for screen readers */}
          <div aria-live="polite" className="sr-only">
            {voiceState === "listening" ? t("voice.listening" as Parameters<typeof t>[0]) : ""}
          </div>

          {voiceState === "listening" && (
            <p className="text-[11px] text-red-600 mt-1.5 font-medium flex items-center gap-1">
              <span className="inline-block w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              {t("voice.listening" as Parameters<typeof t>[0])}
            </p>
          )}

          {voiceState === "error" && voiceError && (
            <p className="text-[11px] text-[var(--color-danger)] mt-1.5 leading-normal" role="alert">
              {voiceError}
            </p>
          )}

          {privacyNoticeVisible && voiceState !== "error" && (
            <p className="text-[11px] text-[var(--color-muted)] mt-1.5 leading-normal">
              {t("voice.privacy_notice" as Parameters<typeof t>[0])}
            </p>
          )}
          </details>
        </div>
      </div>

      {pickedProducts.length > 0 && (
        <div
          className="mb-4 rounded-[var(--radius-card)] border border-[var(--color-brand)] bg-[var(--color-brand-tint)] p-4"
          data-testid="browse-picked"
        >
          <p className="text-sm font-bold text-[var(--color-ink)]">
            {t("browse.picked", { name: pickedProducts.map((p) => p.productName).join(", ") })}
          </p>
          <p className="text-xs text-[var(--color-muted)] mt-0.5">{t("browse.pickedNote")}</p>
        </div>
      )}

      {/* Six Quick Questions with Tappable Chips */}
      <div className="space-y-4">
        {/* Q1: Business Type */}
        <div className="bg-white rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 sm:p-5 shadow-sm">
          <label className="block text-sm font-bold text-[var(--color-ink)] mb-1">
            1. {t("advisorQuestions.q2_business_title")}
          </label>
          <p className="text-xs text-[var(--color-muted)] mb-3">
            {t("advisorQuestions.q2_business_desc")}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {[
              { id: "micro", label: t("advisorQuestions.q2_opt_micro") },
              { id: "prof", label: t("advisorQuestions.q2_opt_prof") },
              { id: "multi", label: t("advisorQuestions.q2_opt_multi") },
              { id: "mfg", label: t("advisorQuestions.q2_opt_mfg") },
              { id: "restaurant", label: t("advisorUi.optRestaurant") },
              { id: "other", label: t("advisorUi.optOther") },
            ].map((opt) => {
              const selected = businessType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setBusinessType(opt.id)}
                  className={`text-left text-xs p-3 rounded-xl border-2 transition-all min-h-[48px] flex items-center justify-between ${
                    selected
                      ? "border-[var(--color-brand)] bg-[var(--color-brand-tint)] text-[var(--color-brand)] font-bold shadow-sm"
                      : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:border-gray-300"
                  }`}
                >
                  <span className="line-clamp-2">{opt.label}</span>
                  {selected && <Check className="w-3.5 h-3.5 flex-shrink-0 ml-1" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Q2: Staff Count */}
        <div className="bg-white rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 sm:p-5 shadow-sm">
          <label className="block text-sm font-bold text-[var(--color-ink)] mb-1">
            2. {t("advisorQuestions.q3_lbl_employees")}
          </label>
          <p className="text-xs text-[var(--color-muted)] mb-3">
            {t("advisorUi.staffDesc")}
          </p>

          <div className="flex flex-wrap gap-2">
            {[
              { val: 2, label: t("advisorUi.staffRange", { min: 1, max: 2 }) },
              { val: 5, label: t("advisorUi.staffRange", { min: 3, max: 5 }) },
              { val: 8, label: t("advisorUi.staffRange", { min: 6, max: 10 }) },
              { val: 15, label: t("advisorUi.staffRange", { min: 11, max: 25 }) },
              { val: 30, label: t("advisorUi.staffPlus", { min: 25 }) },
            ].map((opt) => {
              const selected = employeeCount === opt.val;
              return (
                <button
                  key={opt.val}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setEmployeeCount(opt.val)}
                  className={`text-xs px-3.5 py-2.5 rounded-full border-2 transition-all min-h-[44px] flex items-center gap-1.5 ${
                    selected
                      ? "border-[var(--color-brand)] bg-[var(--color-brand-tint)] text-[var(--color-brand)] font-bold"
                      : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:border-gray-300"
                  }`}
                >
                  {opt.label}
                  {selected && <Check className="w-3 h-3" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Q3: Number of Sites */}
        <div className="bg-white rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 sm:p-5 shadow-sm">
          <label className="block text-sm font-bold text-[var(--color-ink)] mb-1">
            3. {t("advisorQuestions.q3_lbl_sites")}
          </label>
          <p className="text-xs text-[var(--color-muted)] mb-3">
            {t("advisorUi.sitesDesc")}
          </p>

          <div className="flex flex-wrap gap-2">
            {[
              { val: 1, label: t("advisorUi.siteOne", { n: 1 }) },
              { val: 2, label: t("advisorUi.siteMany", { n: 2 }) },
              { val: 4, label: t("advisorUi.sitePlus", { n: 3 }) },
            ].map((opt) => {
              const selected = numSites === opt.val;
              return (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setNumSites(opt.val)}
                  className={`text-xs px-3.5 py-2.5 rounded-full border-2 transition-all min-h-[44px] flex items-center gap-1.5 ${
                    selected
                      ? "border-[var(--color-brand)] bg-[var(--color-brand-tint)] text-[var(--color-brand)] font-bold"
                      : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:border-gray-300"
                  }`}
                >
                  {opt.label}
                  {selected && <Check className="w-3 h-3" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Q4: Telecom Services Needed (Multi-select) */}
        <div className="bg-white rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 sm:p-5 shadow-sm">
          <label className="block text-sm font-bold text-[var(--color-ink)] mb-1">
            4. {t("advisorQuestions.q4_needs_title")}
          </label>
          <p className="text-xs text-[var(--color-muted)] mb-3">
            {t("advisorQuestions.q4_needs_desc")} {t("advisorUi.chooseAll")}
          </p>

          <div className="grid grid-cols-2 gap-2">
            {[
              { id: "connectivity", label: t("advisorQuestions.q4_opt_connectivity") },
              { id: "mobile", label: t("advisorQuestions.q4_opt_mobile") },
              { id: "calling", label: t("advisorQuestions.q4_opt_calling") },
              { id: "cctv", label: t("advisorQuestions.q4_opt_cctv") },
              { id: "cloud", label: t("advisorQuestions.q4_opt_cloud") },
              { id: "iot", label: t("advisorQuestions.q4_opt_iot") },
            ].map((opt) => {
              const selected = needs.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => toggleNeed(opt.id)}
                  className={`text-left text-xs p-3 rounded-xl border-2 transition-all min-h-[48px] flex items-center justify-between ${
                    selected
                      ? "border-[var(--color-brand)] bg-[var(--color-brand-tint)] text-[var(--color-brand)] font-bold shadow-sm"
                      : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:border-gray-300"
                  }`}
                >
                  <span className="line-clamp-2">{opt.label}</span>
                  {selected && <Check className="w-3.5 h-3.5 flex-shrink-0 ml-1" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Q5: Current Internet Connection */}
        <div className="bg-white rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 sm:p-5 shadow-sm">
          <label className="block text-sm font-bold text-[var(--color-ink)] mb-1">
            5. {t("advisorQuestions.q5_setup_title")}
          </label>
          <p className="text-xs text-[var(--color-muted)] mb-3">
            {t("advisorQuestions.q5_setup_desc")}
          </p>

          <div className="flex flex-wrap gap-2">
            {[
              { id: "none", label: t("advisorQuestions.q5_opt_none") },
              { id: "local", label: t("advisorQuestions.q5_opt_local") },
              { id: "airtel", label: t("advisorQuestions.q5_opt_airtel") },
              { id: "jio", label: t("advisorQuestions.q5_opt_jio") },
              { id: "bsnl", label: t("advisorQuestions.q5_opt_bsnl") },
            ].map((opt) => {
              const selected = currentInternet === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCurrentInternet(opt.id)}
                  className={`text-xs px-3.5 py-2.5 rounded-full border-2 transition-all min-h-[44px] flex items-center gap-1.5 ${
                    selected
                      ? "border-[var(--color-brand)] bg-[var(--color-brand-tint)] text-[var(--color-brand)] font-bold"
                      : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:border-gray-300"
                  }`}
                >
                  {opt.label}
                  {selected && <Check className="w-3 h-3" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Q6: Monthly Spend / Budget */}
        <div className="bg-white rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 sm:p-5 shadow-sm">
          <label className="block text-sm font-bold text-[var(--color-ink)] mb-1">
            6. {t("advisorQuestions.q6_spend_title")}
          </label>
          <p className="text-xs text-[var(--color-muted)] mb-3">
            {t("advisorQuestions.q6_spend_desc")}
          </p>

          <div className="flex flex-wrap gap-2">
            {[
              { val: 800, label: t("advisorUi.spendUnder", { amount: formatInr(1000) }) },
              { val: 1500, label: t("advisorUi.spendRange", { min: formatInr(1000), max: formatInr(2500) }) },
              { val: 3500, label: t("advisorUi.spendRange", { min: formatInr(2500), max: formatInr(5000) }) },
              { val: 6500, label: t("advisorUi.spendPlus", { amount: formatInr(5000) }) },
            ].map((opt) => {
              const selected = spend === opt.val;
              return (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setSpend(opt.val)}
                  className={`text-xs px-3.5 py-2.5 rounded-full border-2 transition-all min-h-[44px] flex items-center gap-1.5 ${
                    selected
                      ? "border-[var(--color-brand)] bg-[var(--color-brand-tint)] text-[var(--color-brand)] font-bold"
                      : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:border-gray-300"
                  }`}
                >
                  {opt.label}
                  {selected && <Check className="w-3 h-3" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Typing indicator / analysis banner */}
      {isAnalyzing && (
        <div className="mt-4 p-4 rounded-xl bg-[var(--color-brand-tint)] border border-[var(--color-brand)] text-center animate-pulse flex items-center justify-center gap-2 text-sm font-semibold text-[var(--color-brand)]">
          <Sparkles className="w-4 h-4 animate-spin" />
          <span>{t("advisorUi.analyzing")}</span>
        </div>
      )}

      {/* Primary CTA and Navigation */}
      <div className="mt-6 flex flex-col sm:flex-row items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={onBack}
          disabled={isAnalyzing}
          className="w-full sm:w-auto min-h-[48px] px-6"
        >
          {t("common.back")}
        </Button>

        <Button
          type="button"
          variant="primary"
          size="lg"
          loading={isAnalyzing}
          onClick={() => handleSubmitAdvisor()}
          className="w-full sm:flex-1 min-h-[48px] flex items-center justify-center gap-2"
        >
          <Sparkles className="w-4 h-4" />
          <span>{t("advisorQuestions.q6_btn_submit")}</span>
        </Button>

        <button
          type="button"
          onClick={onHandoffClick}
          className="text-xs text-[var(--color-muted)] hover:text-[var(--color-brand)] underline py-2 sm:py-0"
        >
          {t("handoff.title")}
        </button>
      </div>
    </div>
  );
}
