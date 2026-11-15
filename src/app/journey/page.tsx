"use client";

import React, { useState, useEffect } from "react";
import { Stepper } from "@/components/ui/Stepper";
import { useLocale } from "@/context/LocaleContext";
import { Step1Gstin, type GstinConfirmData } from "@/components/journey/Step1Gstin";
import { Step2Advisor, type AdvisorResultPayload } from "@/components/journey/Step2Advisor";
import { Step3Quote } from "@/components/journey/Step3Quote";
import { Step4Kyc } from "@/components/journey/Step4Kyc";
import { HandoffModal } from "@/components/journey/HandoffModal";

const SESSION_STORAGE_KEY = "accel_sathi_journey_state_v1";

interface QuoteSelectionPayload {
  bundle: unknown;
  quote: unknown;
  payYearly: boolean;
  spreadSetupFee: boolean;
}

export interface KycSummaryPayload {
  applicantId: string;
  tradeName: string;
  consentToken: string;
  overallStatus: string;
  isEsignComplete: boolean;
}

interface SavedJourneyState {
  currentStep: number;
  gstinData?: GstinConfirmData;
  advisorResult?: AdvisorResultPayload;
  quoteSelection?: QuoteSelectionPayload;
  kycSummary?: KycSummaryPayload;
}

export default function JourneyPage() {
  const { locale } = useLocale();

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [gstinData, setGstinData] = useState<GstinConfirmData | undefined>(undefined);
  const [advisorResult, setAdvisorResult] = useState<AdvisorResultPayload | undefined>(undefined);
  const [quoteSelection, setQuoteSelection] = useState<QuoteSelectionPayload | undefined>(undefined);
  const [kycSummary, setKycSummary] = useState<KycSummaryPayload | undefined>(undefined);
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  // Restore state from sessionStorage on mount (client only)
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        const parsed: SavedJourneyState = JSON.parse(saved);
        if (parsed.currentStep) setCurrentStep(parsed.currentStep);
        if (parsed.gstinData) setGstinData(parsed.gstinData);
        if (parsed.advisorResult) setAdvisorResult(parsed.advisorResult);
        if (parsed.quoteSelection) setQuoteSelection(parsed.quoteSelection);
        if (parsed.kycSummary) setKycSummary(parsed.kycSummary);
      }
    } catch {
      // Ignore sessionStorage read errors
    } finally {
      setIsLoaded(true);
    }
  }, []);

  // Sync state to sessionStorage whenever it changes
  useEffect(() => {
    if (!isLoaded) return;
    try {
      const stateToSave: SavedJourneyState = {
        currentStep,
        gstinData,
        advisorResult,
        quoteSelection,
        kycSummary,
      };
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(stateToSave));
    } catch {
      // Ignore write errors
    }
  }, [currentStep, gstinData, advisorResult, quoteSelection, kycSummary, isLoaded]);

  // Step 1: GSTIN Confirmed
  function handleGstinConfirm(data: GstinConfirmData) {
    setGstinData(data);
    setCurrentStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Step 1: GSTIN Skipped
  function handleGstinSkip() {
    setGstinData({ hasGstin: false });
    setCurrentStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Step 2: Advisor Completed
  function handleAdvisorProceed(result: AdvisorResultPayload) {
    setAdvisorResult(result);
    setCurrentStep(3);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Step 3: Quote Accepted
  function handleQuoteProceed(selection: QuoteSelectionPayload) {
    setQuoteSelection(selection);
    setCurrentStep(4);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Step 4: KYC Completed
  function handleKycProceed(summary: KycSummaryPayload) {
    setKycSummary(summary);
    setCurrentStep(5);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Back Button Handlers
  function handleBackToStep1() {
    setCurrentStep(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleBackToStep2() {
    setCurrentStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleBackToStep3() {
    setCurrentStep(3);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleBackToStep4() {
    setCurrentStep(4);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-[var(--color-background)] py-4 sm:py-6 px-3 sm:px-4">
      <div className="max-w-3xl mx-auto">
        {/* Progress Stepper */}
        <div className="mb-6 bg-white rounded-2xl p-3 sm:p-4 border border-[var(--color-border)] shadow-xs">
          <Stepper currentStep={currentStep} />
        </div>

        {/* Step 1: Business ID & GSTIN */}
        {currentStep === 1 && (
          <Step1Gstin
            initialGstin={gstinData?.gstin || ""}
            onConfirm={handleGstinConfirm}
            onSkip={handleGstinSkip}
            onHandoffClick={() => setHandoffOpen(true)}
          />
        )}

        {/* Step 2: Sathi Advises */}
        {currentStep === 2 && (
          <Step2Advisor
            initialAnswers={{
              businessType: gstinData?.hasGstin ? "prof" : "micro",
              segment: gstinData?.hasGstin ? "prof" : "micro",
              employeeCount: 2,
              numSites: 1,
              needsCategories: ["connectivity"],
              currentSetup: "none",
            }}
            onProceedToQuote={handleAdvisorProceed}
            onBack={handleBackToStep1}
            onHandoffClick={() => setHandoffOpen(true)}
          />
        )}

        {/* Step 3: Price and Why (Sathi Receipt) */}
        {currentStep === 3 && advisorResult && (
          <Step3Quote
            initialResult={advisorResult}
            onProceedToKyc={handleQuoteProceed}
            onBack={handleBackToStep2}
            onHandoffClick={() => setHandoffOpen(true)}
          />
        )}

        {/* Step 4: Smart KYC */}
        {currentStep === 4 && (
          <Step4Kyc
            initialApplicantId={gstinData?.hasGstin ? "K03" : "K01"}
            bundleNeedsUdyam={false}
            onProceed={handleKycProceed}
            onBack={handleBackToStep3}
          />
        )}

        {/* Step 5: Order Confirmation & Live Tracker (Coming in P8) */}
        {currentStep === 5 && (
          <div className="bg-white rounded-[var(--radius-card)] border border-[var(--color-border)] p-8 text-center max-w-lg mx-auto shadow-sm space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-[#F0FDF4] text-[#12805C] flex items-center justify-center font-bold text-xl">
              ✓
            </div>
            <h3 className="text-xl font-bold text-[var(--color-ink)]">
              KYC &amp; Consent Completed
            </h3>
            <p className="text-xs text-[var(--color-muted)] leading-relaxed">
              Business: <strong className="text-[var(--color-ink)]">{kycSummary?.tradeName}</strong><br />
              Status: <span className="font-semibold text-[#12805C]">{kycSummary?.overallStatus}</span><br />
              Digital Consent Token issued under DPDP Act 2023. Live Order Tracker &amp; UPI Setup arrives in Phase P8.
            </p>
            <button
              onClick={handleBackToStep4}
              className="text-xs font-semibold text-[var(--color-brand)] hover:underline block mx-auto"
            >
              ← Back to Smart KYC
            </button>
          </div>
        )}
      </div>

      {/* Human Handoff Modal */}
      <HandoffModal
        isOpen={handoffOpen}
        onClose={() => setHandoffOpen(false)}
        lang={locale}
      />
    </div>
  );
}
