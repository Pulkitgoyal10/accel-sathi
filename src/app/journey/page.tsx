"use client";

import React, { useState, useEffect } from "react";
import { Stepper } from "@/components/ui/Stepper";
import { useLocale } from "@/context/LocaleContext";
import { Step1Gstin, type GstinConfirmData } from "@/components/journey/Step1Gstin";
import { Step2Advisor, type AdvisorResultPayload } from "@/components/journey/Step2Advisor";
import { Step3Quote } from "@/components/journey/Step3Quote";
import { Step4Kyc } from "@/components/journey/Step4Kyc";
import { Step5Tracker } from "@/components/journey/Step5Tracker";
import { HandoffModal } from "@/components/journey/HandoffModal";
import { maskGstin } from "@/domain/gstin";
import { JOURNEY_STATE_KEY, readBrowsePick, type BrowsePick } from "@/lib/browsePick";

const SESSION_STORAGE_KEY = JOURNEY_STATE_KEY;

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
  const [browsePick, setBrowsePick] = useState<BrowsePick | undefined>(undefined);

  // Restore state from sessionStorage on mount (client only)
  useEffect(() => {
    document.title = "Customer Journey · Accel Sathi";
    setBrowsePick(readBrowsePick());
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
            pickedProduct={browsePick}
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

        {/* Step 5: Live Installation Tracker & UPI Autopay */}
        {currentStep === 5 && (
          <Step5Tracker
            bundle={
              advisorResult?.bundle || {
                items: [
                  {
                    productId: "P01",
                    productName: "Biz Fibre 100",
                    category: "Connectivity",
                    unit: "per site",
                    quantity: 1,
                    unitPriceInr: 1099,
                    totalMonthlyInr: 1099,
                    oneTimeSetupInr: 0,
                    minContractMonths: 12,
                    typicalInstallDays: 5,
                    reason: "Base broadband for business",
                  },
                ],
                held: [],
                additionsForDependency: [],
                monthlyTotalInr: 1099,
                oneTimeSetupInr: 0,
                maxContractMonths: 12,
                maxTypicalInstallDays: 5,
              }
            }
            consentToken={
              kycSummary?.consentToken ||
              (typeof window !== "undefined"
                ? sessionStorage.getItem("accel_sathi_consent_token") || ""
                : "")
            }
            maskedGstin={gstinData?.gstin ? maskGstin(gstinData.gstin) : undefined}
            tradeName={kycSummary?.tradeName || gstinData?.tradeName}
            segment={advisorResult?.profile?.segment}
            onBackToKyc={handleBackToStep4}
            onHandoffClick={() => setHandoffOpen(true)}
          />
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
