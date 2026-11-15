"use client";

import React, { useState } from "react";
import { useLocale } from "@/context/LocaleContext";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { LanguageSwitch } from "@/components/ui/LanguageSwitch";
import { CheckCircle2, AlertTriangle, Building2, HelpCircle, ArrowRight } from "lucide-react";

export interface GstinConfirmData {
  hasGstin: boolean;
  gstin?: string;
  tradeName?: string;
  city?: string;
  cityTier?: number;
  status?: string | null;
}

interface Step1GstinProps {
  initialGstin?: string;
  onConfirm: (data: GstinConfirmData) => void;
  onSkip: () => void;
  onHandoffClick: () => void;
}

export function Step1Gstin({
  initialGstin = "",
  onConfirm,
  onSkip,
  onHandoffClick,
}: Step1GstinProps) {
  const { t } = useLocale();

  const [gstinInput, setGstinInput] = useState(initialGstin);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // States: "input" | "confirmed_hit" | "did_you_mean" | "status_warning" | "skipped_notice"
  const [viewState, setViewState] = useState<
    "input" | "confirmed_hit" | "did_you_mean" | "status_warning" | "skipped_notice"
  >("input");

  const [hitData, setHitData] = useState<{
    tradeName?: string;
    city?: string;
    state?: string;
    tier?: number;
    masked?: string;
    status?: string;
    suggestion?: {
      tradeName?: string;
      city?: string;
      masked?: string;
      gstin?: string;
    };
  }>({});

  async function handleVerify(inputVal = gstinInput) {
    const cleaned = inputVal.trim().toUpperCase().replace(/[^0-9A-Z]/g, "");
    if (!cleaned || cleaned.length < 15) {
      setErrorMsg("Please enter a 15-character GSTIN (e.g. 03PJNXS4821G1ZB)");
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/lookup/gstin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ gstin: cleaned }),
      });

      const data = await res.json();

      if (data.ok) {
        setHitData({
          tradeName: data.tradeName,
          city: data.city,
          state: data.state,
          tier: data.tier,
          masked: data.masked,
          status: data.status,
        });

        if (data.status === "Cancelled" || data.status === "Suspended") {
          setViewState("status_warning");
        } else {
          setViewState("confirmed_hit");
        }
      } else if (data.code === "DID_YOU_MEAN" && data.suggestion) {
        setHitData({
          suggestion: data.suggestion,
        });
        setViewState("did_you_mean");
      } else {
        // Not verified in registry
        setErrorMsg(
          "We could not find this GSTIN in the registry. You can still continue freely without one (15 of 25 products require no GSTIN)."
        );
      }
    } catch {
      setErrorMsg("Verification request failed. You may continue without a GSTIN.");
    } finally {
      setLoading(false);
    }
  }

  function handleSkipClick() {
    setViewState("skipped_notice");
  }

  return (
    <div className="w-full max-w-lg mx-auto animate-fade-in">
      {/* View State: Initial Input Form */}
      {viewState === "input" && (
        <div className="bg-white rounded-[var(--radius-card)] border border-[var(--color-border)] p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-[var(--color-brand)] tracking-wider uppercase">
              {t("stepper.step1")} · {t("stepper.step1_time")}
            </span>
            <div className="flex items-center gap-2">
              <LanguageSwitch />
              <Pill variant="simulated">{t("common.simulatedTag")}</Pill>
            </div>
          </div>

          <h2 className="text-xl sm:text-2xl font-bold text-[var(--color-ink)] mb-2">
            {t("advisorQuestions.q1_gstin_title")}
          </h2>
          <p className="text-sm text-[var(--color-muted)] mb-6 leading-relaxed">
            {t("advisorQuestions.q1_gstin_desc")}
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleVerify();
            }}
          >
            <div className="mb-4">
              <label
                htmlFor="gstin-input"
                className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-ink)] mb-2"
              >
                15-Character GSTIN Number
              </label>
              <input
                id="gstin-input"
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck="false"
                maxLength={15}
                value={gstinInput}
                onChange={(e) => {
                  setGstinInput(e.target.value.toUpperCase());
                  setErrorMsg(null);
                }}
                placeholder={t("advisorQuestions.q1_gstin_placeholder")}
                className="w-full text-lg sm:text-xl font-mono tracking-wider uppercase px-4 py-3.5 rounded-xl border-2 border-[var(--color-border)] bg-white text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand-tint)] transition-all min-h-[48px]"
                aria-describedby={errorMsg ? "gstin-error" : undefined}
              />
            </div>

            {errorMsg && (
              <div
                id="gstin-error"
                role="alert"
                className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p>{errorMsg}</p>
                  <button
                    type="button"
                    onClick={handleSkipClick}
                    className="mt-1 font-semibold underline text-amber-900 hover:text-amber-950 block"
                  >
                    Continue without GSTIN now →
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3">
              <Button
                id="gstin-verify-btn"
                type="submit"
                variant="primary"
                size="lg"
                loading={loading}
                disabled={gstinInput.trim().length === 0}
                className="w-full min-h-[48px]"
              >
                {t("advisorQuestions.q1_gstin_btn_verify")}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={handleSkipClick}
                className="w-full min-h-[48px] border-2"
              >
                {t("advisorQuestions.q1_gstin_btn_skip")}
              </Button>
            </div>
          </form>

          {/* Helper hint & handoff */}
          <div className="mt-6 pt-4 border-t border-[var(--color-border)] flex items-center justify-between text-xs text-[var(--color-muted)]">
            <span className="flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[var(--color-brand)]" />
              15 of 25 products require no GSTIN
            </span>
            <button
              type="button"
              onClick={onHandoffClick}
              className="font-medium text-[var(--color-brand)] hover:underline flex items-center gap-1"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              {t("handoff.title")}
            </button>
          </div>
        </div>
      )}

      {/* View State: Confirmed Hit (Active GSTIN) */}
      {viewState === "confirmed_hit" && (
        <div className="bg-white rounded-[var(--radius-card)] border-2 border-[var(--color-success)] p-6 shadow-sm animate-fade-in">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[var(--color-success)]" />
              <span className="text-sm font-bold text-[var(--color-success)]">
                GSTIN Verified in Registry
              </span>
            </div>
            <Pill variant="simulated">Simulated (registry)</Pill>
          </div>

          <div className="bg-[var(--color-background)] rounded-xl p-4 border border-[var(--color-border)] mb-5">
            <p className="text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wider mb-1">
              Registered Trade Name
            </p>
            <p className="text-lg font-bold text-[var(--color-ink)] mb-3">
              {hitData.tradeName || "Registered Business"}
            </p>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[var(--color-muted)] block">Location</span>
                <span className="font-semibold text-[var(--color-ink)]">
                  {hitData.city}, {hitData.state}
                </span>
              </div>
              <div>
                <span className="text-[var(--color-muted)] block">Coverage Tier</span>
                <span className="font-semibold text-[var(--color-ink)]">
                  City Tier {hitData.tier}
                </span>
              </div>
              <div className="col-span-2 pt-2 border-t border-[var(--color-border)]">
                <span className="text-[var(--color-muted)] block">Masked GSTIN</span>
                <span className="font-mono font-semibold text-[var(--color-ink)]">
                  {hitData.masked}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => {
                onConfirm({
                  hasGstin: true,
                  gstin: gstinInput,
                  tradeName: hitData.tradeName,
                  city: hitData.city,
                  cityTier: hitData.tier,
                  status: hitData.status || "Active",
                });
              }}
              className="w-full min-h-[48px]"
            >
              {t("advisorQuestions.q1_gstin_btn_confirm")}
            </Button>

            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setViewState("input");
              }}
              className="text-xs text-[var(--color-muted)]"
            >
              Not your business? Enter different GSTIN
            </Button>
          </div>
        </div>
      )}

      {/* View State: DID_YOU_MEAN 1-character typo suggestion */}
      {viewState === "did_you_mean" && hitData.suggestion && (
        <div className="bg-white rounded-[var(--radius-card)] border-2 border-[var(--color-warning)] p-6 shadow-sm animate-fade-in">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="w-5 h-5 text-[var(--color-warning)]" />
            <h3 className="text-base font-bold text-[var(--color-ink)]">
              Did you mean this registered business?
            </h3>
          </div>

          <p className="text-xs text-[var(--color-muted)] mb-4 leading-relaxed">
            We noticed a 1-character difference in the registry. Please confirm if this is your business:
          </p>

          <div className="bg-amber-50 rounded-xl p-4 border border-amber-200 mb-5 text-xs">
            <p className="font-semibold text-[var(--color-muted)] uppercase tracking-wider mb-1">
              Trade Name
            </p>
            <p className="text-base font-bold text-[var(--color-ink)] mb-2">
              {hitData.suggestion.tradeName}
            </p>
            <p className="text-[var(--color-muted)]">
              City: <strong className="text-[var(--color-ink)]">{hitData.suggestion.city}</strong> · Number: <strong className="font-mono text-[var(--color-ink)]">{hitData.suggestion.masked}</strong>
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => {
                onConfirm({
                  hasGstin: true,
                  tradeName: hitData.suggestion?.tradeName,
                  city: hitData.suggestion?.city,
                  status: "Active",
                });
              }}
              className="w-full min-h-[48px]"
            >
              Yes, use this business
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => setViewState("input")}
              className="w-full min-h-[48px]"
            >
              No, re-type number
            </Button>
          </div>
        </div>
      )}

      {/* View State: Cancelled or Suspended GSTIN */}
      {viewState === "status_warning" && (
        <div className="bg-white rounded-[var(--radius-card)] border-2 border-red-300 p-6 shadow-sm animate-fade-in">
          <div className="flex items-center justify-between mb-3">
            <Pill variant="failed">GSTIN {hitData.status}</Pill>
            <Pill variant="simulated">Simulated (registry)</Pill>
          </div>

          <h3 className="text-lg font-bold text-[var(--color-ink)] mb-2">
            GSTIN status is {hitData.status}
          </h3>

          <p className="text-sm text-[var(--color-muted)] mb-4 leading-relaxed">
            GST products are temporarily paused for this number, but <strong>15 GST-free products remain active and available</strong>. You are not blocked.
          </p>

          <div className="bg-red-50 rounded-xl p-3.5 border border-red-200 mb-5 text-xs text-red-900">
            <p className="font-semibold mb-0.5">{hitData.tradeName}</p>
            <p>{hitData.city}, {hitData.state} · {hitData.masked}</p>
          </div>

          <div className="flex flex-col gap-3">
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => {
                onConfirm({
                  hasGstin: false, // Treat as non-GST to access the 15 GST-free products
                  tradeName: hitData.tradeName,
                  city: hitData.city,
                  cityTier: hitData.tier,
                  status: hitData.status,
                });
              }}
              className="w-full min-h-[48px]"
            >
              Continue with 15 GST-free products
            </Button>

            <Button
              type="button"
              variant="ghost"
              onClick={() => setViewState("input")}
              className="text-xs text-[var(--color-muted)]"
            >
              Try another GSTIN
            </Button>
          </div>
        </div>
      )}

      {/* View State: User Skipped GSTIN */}
      {viewState === "skipped_notice" && (
        <div className="bg-white rounded-[var(--radius-card)] border border-[var(--color-border)] p-6 shadow-sm animate-fade-in text-center">
          <div className="w-12 h-12 rounded-full bg-[var(--color-brand-tint)] text-[var(--color-brand)] flex items-center justify-center mx-auto mb-4">
            <Building2 className="w-6 h-6" />
          </div>

          <h3 className="text-xl font-bold text-[var(--color-ink)] mb-2">
            {t("advisorQuestions.q1_gstin_not_blocked")}
          </h3>

          <p className="text-sm text-[var(--color-muted)] mb-6 leading-relaxed max-w-sm mx-auto">
            {t("advisorQuestions.q1_gstin_free_products")}
          </p>

          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={() => {
              onSkip();
            }}
            className="w-full min-h-[48px] flex items-center justify-center gap-2"
          >
            <span>{t("advisorQuestions.q1_gstin_continue_advisor")}</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
