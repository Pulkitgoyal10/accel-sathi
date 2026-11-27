"use client";

import { fadeIn } from "@/components/motion/presets";
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Stepper } from "@/components/ui/Stepper";
import { Button } from "@/components/ui/Button";
import { useLocale } from "@/context/LocaleContext";
import { Step1Gstin, type GstinConfirmData } from "@/components/journey/Step1Gstin";
import { Step2Advisor, type AdvisorAnswers, type AdvisorResultPayload } from "@/components/journey/Step2Advisor";
import { Step3Quote, type LiveQuote, type QuoteSelectionPayload } from "@/components/journey/Step3Quote";
import { Step4Kyc } from "@/components/journey/Step4Kyc";
import { Step5Tracker } from "@/components/journey/Step5Tracker";
import { track } from "@/lib/track";
import { HandoffModal } from "@/components/journey/HandoffModal";
import { SaveProgressCard } from "@/components/account/SaveProgressCard";
import { ensureGuestSession, type JourneySnapshot } from "@/lib/accountClient";
import { maskGstin } from "@/domain/gstin";
import {
  isOrderLocked,
  parseStep,
  resolveStep,
  type JourneyNavState,
  type JourneyStep,
} from "@/domain/journeyNav";
import { JOURNEY_STATE_KEY, readBrowsePicks, type BrowsePick } from "@/lib/browsePick";
import {
  NAV_BACK_EVENT,
  NAV_START_OVER_EVENT,
  clearJourneyStorage,
  hasStoredOrder,
} from "@/lib/journeyStorage";

const SESSION_STORAGE_KEY = JOURNEY_STATE_KEY;

export interface KycSummaryPayload {
  applicantId: string;
  tradeName: string;
  consentToken: string;
  overallStatus: string;
  isEsignComplete: boolean;
}

interface SavedJourneyState {
  /** Kept for tabs saved before E1; the step now comes from the URL. */
  currentStep?: number;
  gstinData?: GstinConfirmData;
  advisorAnswers?: AdvisorAnswers;
  advisorResult?: AdvisorResultPayload;
  quoteSelection?: QuoteSelectionPayload;
  kycSummary?: KycSummaryPayload;
}

function stepUrl(step: number): string {
  return `/journey?step=${step}`;
}

export default function JourneyPage() {
  // useSearchParams needs a Suspense boundary in the App Router, or the build fails.
  return (
    <Suspense fallback={<JourneyLoading />}>
      <JourneyFlow />
    </Suspense>
  );
}

function JourneyLoading() {
  const { t } = useLocale();
  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-[var(--color-background)] py-6 px-3" aria-busy="true">
      <p className="text-center text-sm text-[var(--color-muted)]">{t("journeyNav.loading")}</p>
    </div>
  );
}

function JourneyFlow() {
  const { locale, t } = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedStep = parseStep(searchParams.get("step"));

  const [gstinData, setGstinData] = useState<GstinConfirmData | undefined>(undefined);
  const [advisorAnswers, setAdvisorAnswers] = useState<AdvisorAnswers | undefined>(undefined);
  const [advisorResult, setAdvisorResult] = useState<AdvisorResultPayload | undefined>(undefined);
  const [quoteSelection, setQuoteSelection] = useState<QuoteSelectionPayload | undefined>(undefined);
  const [kycSummary, setKycSummary] = useState<KycSummaryPayload | undefined>(undefined);
  const [hasOrder, setHasOrder] = useState(false);
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [browsePicks, setBrowsePicks] = useState<BrowsePick[]>([]);
  // The price step's current bundle (add-ons included) and how often its add-ons changed.
  const [liveQuote, setLiveQuote] = useState<LiveQuote | undefined>(undefined);
  const [addonChanges, setAddonChanges] = useState(0);
  const countAddonChange = useCallback(() => setAddonChanges((n) => n + 1), []);

  // Steps we left with router.push, so "back" can use real history (router.back) when the
  // previous history entry is the previous step, and fall back to replace otherwise.
  const pushedFrom = useRef<number[]>([]);
  const lastStep = useRef<number | undefined>(undefined);

  // Restore state from sessionStorage on mount (client only)
  useEffect(() => {
    document.title = "Customer Journey · Accel Sathi";
    setBrowsePicks(readBrowsePicks());
    setHasOrder(hasStoredOrder());
    try {
      const saved = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        const parsed: SavedJourneyState = JSON.parse(saved);
        if (parsed.gstinData) setGstinData(parsed.gstinData);
        if (parsed.advisorAnswers) setAdvisorAnswers(parsed.advisorAnswers);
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
        gstinData,
        advisorAnswers,
        advisorResult,
        quoteSelection,
        kycSummary,
      };
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(stateToSave));
    } catch {
      // Ignore write errors
    }
  }, [gstinData, advisorAnswers, advisorResult, quoteSelection, kycSummary, isLoaded]);

  const navState: JourneyNavState = useMemo(
    () => ({
      gstinDone: !!gstinData,
      hasAdvisorResult: !!advisorResult,
      hasQuoteSelection: !!quoteSelection,
      hasKycSummary: !!kycSummary,
      hasOrder,
    }),
    [gstinData, advisorResult, quoteSelection, kycSummary, hasOrder],
  );

  const currentStep: JourneyStep = resolveStep(requestedStep, navState);
  const locked = isOrderLocked(navState);

  // Consent-gated funnel counts: the step reached, the language and the segment code only.
  useEffect(() => {
    if (!isLoaded) return;
    const props = { step: currentStep, lang: locale, segment: advisorAnswers?.segment };
    const name = ([undefined, undefined, "advisor", "quote", "kyc_start", "kyc"] as const)[currentStep];
    if (name) track(name, props);
    if (hasOrder) track("order", props);
  }, [isLoaded, currentStep, hasOrder, locale, advisorAnswers?.segment]);

  // Deep links, stale history entries and a missing ?step= all settle on an allowed step.
  // This runs on mount and on every URL change, which includes the phone's Back button (popstate).
  useEffect(() => {
    if (!isLoaded) return;
    if (requestedStep !== currentStep) router.replace(stepUrl(currentStep), { scroll: false });
  }, [isLoaded, requestedStep, currentStep, router]);

  // When history moved back onto the step we pushed from, forget that push.
  useEffect(() => {
    const prev = lastStep.current;
    lastStep.current = currentStep;
    if (prev !== undefined && currentStep < prev) {
      const stack = pushedFrom.current;
      if (stack.length > 0 && stack[stack.length - 1] === currentStep) stack.pop();
    }
  }, [currentStep]);

  // Leaving the price step ends that visit: S3 restores its choices from the accepted selection.
  useEffect(() => {
    if (currentStep === 3) return;
    setLiveQuote(undefined);
    setAddonChanges(0);
  }, [currentStep]);

  const quoteOnScreen = currentStep === 3 ? liveQuote : undefined;
  const quoteToken = quoteOnScreen ? quoteOnScreen.quoteToken : (quoteSelection ?? advisorResult)?.quoteToken;

  /** What a signed-in visitor's account keeps: coded answers and product IDs. No GSTIN, name or text. */
  const journeySnapshot = useCallback((): JourneySnapshot => {
    const bundle = quoteOnScreen?.bundle ?? quoteSelection?.bundle ?? advisorResult?.bundle;
    const segment = advisorAnswers?.segment;
    return {
      step: currentStep,
      answers: advisorAnswers && {
        segment: segment && ["micro", "prof", "multi", "mfg"].includes(segment) ? segment : undefined,
        employeeCount: advisorAnswers.employeeCount,
        numSites: advisorAnswers.numSites,
        needsCategories: advisorAnswers.needsCategories,
        currentSetup: advisorAnswers.currentSetup,
      },
      items: (bundle?.items ?? []).map((i) => ({ id: i.productId, qty: i.quantity })),
    };
  }, [currentStep, advisorAnswers, advisorResult, quoteSelection, quoteOnScreen]);

  const scrollTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

  const goForward = useCallback(
    (to: JourneyStep) => {
      pushedFrom.current.push(currentStep);
      router.push(stepUrl(to), { scroll: false });
      scrollTop();
    },
    [currentStep, router],
  );

  /** One step back: real history when the previous entry is the previous step, else replace. */
  const goBack = useCallback(() => {
    if (currentStep === 1) {
      router.push("/");
      return;
    }
    const target = currentStep - 1;
    const stack = pushedFrom.current;
    if (stack.length > 0 && stack[stack.length - 1] === target) {
      router.back();
    } else {
      router.replace(stepUrl(target), { scroll: false });
    }
    scrollTop();
  }, [currentStep, router]);

  const goToStep = useCallback(
    (target: number) => {
      if (target === currentStep - 1) return goBack();
      router.replace(stepUrl(target), { scroll: false });
      scrollTop();
    },
    [currentStep, goBack, router],
  );

  const startOver = useCallback(() => {
    clearJourneyStorage();
    pushedFrom.current = [];
    setGstinData(undefined);
    setAdvisorAnswers(undefined);
    setAdvisorResult(undefined);
    setQuoteSelection(undefined);
    setKycSummary(undefined);
    setHasOrder(false);
    setBrowsePicks([]);
    router.replace(stepUrl(1), { scroll: false });
    scrollTop();
  }, [router]);

  // Header controls (back arrow, Start over) talk to this page through window events.
  useEffect(() => {
    window.addEventListener(NAV_BACK_EVENT, goBack);
    window.addEventListener(NAV_START_OVER_EVENT, startOver);
    return () => {
      window.removeEventListener(NAV_BACK_EVENT, goBack);
      window.removeEventListener(NAV_START_OVER_EVENT, startOver);
    };
  }, [goBack, startOver]);

  // Step 1: GSTIN Confirmed
  function handleGstinConfirm(data: GstinConfirmData) {
    setGstinData(data);
    goForward(2);
  }

  // Step 1: GSTIN Skipped
  function handleGstinSkip() {
    setGstinData({ hasGstin: false });
    goForward(2);
  }

  // Step 2: Advisor Completed. A new advisor result invalidates everything priced from the old one.
  function handleAdvisorProceed(result: AdvisorResultPayload) {
    setAdvisorResult(result);
    setQuoteSelection(undefined);
    setKycSummary(undefined);
    goForward(3);
  }

  // Step 3: Quote Accepted
  function handleQuoteProceed(selection: QuoteSelectionPayload) {
    setQuoteSelection(selection);
    goForward(4);
  }

  // Step 4: KYC Completed
  function handleKycProceed(summary: KycSummaryPayload) {
    setKycSummary(summary);
    goForward(5);
  }

  const defaultAnswers: AdvisorAnswers = {
    businessType: gstinData?.hasGstin ? "prof" : "micro",
    segment: gstinData?.hasGstin ? "prof" : "micro",
    employeeCount: 2,
    numSites: 1,
    needsCategories: ["connectivity"],
    currentSetup: "none",
  };

  if (!isLoaded) return <JourneyLoading />;

  const stepBody = (
    <>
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
          initialAnswers={advisorAnswers ?? defaultAnswers}
          pickedProducts={browsePicks}
          onAnswersChange={setAdvisorAnswers}
          onProceedToQuote={handleAdvisorProceed}
          onBack={goBack}
          onHandoffClick={() => setHandoffOpen(true)}
        />
      )}

      {/* Step 3: Price and Why (Sathi Receipt) */}
      {currentStep === 3 && advisorResult && (
        <Step3Quote
          initialResult={advisorResult}
          initialSelection={quoteSelection}
          onQuoteChange={setLiveQuote}
          onAddonChange={countAddonChange}
          onProceedToKyc={handleQuoteProceed}
          onBack={goBack}
          onHandoffClick={() => setHandoffOpen(true)}
        />
      )}

      {/* Step 4: Smart KYC */}
      {currentStep === 4 && (
        <Step4Kyc
          initialApplicantId={gstinData?.hasGstin ? "K03" : "K01"}
          bundleNeedsUdyam={false}
          onProceed={handleKycProceed}
          onBack={goBack}
        />
      )}
    </>
  );

  return (
    <div
      className="min-h-[calc(100dvh-4rem)] bg-[var(--color-background)] py-4 sm:py-6 px-3 sm:px-4"
      data-step={currentStep}
      style={{ paddingBottom: "calc(var(--nudge-space, 0px) + 1.5rem)" }}
      // The first thing the visitor does here starts an anonymous session. Page loads do not.
      onPointerDownCapture={() => void ensureGuestSession()}
      onKeyDownCapture={() => void ensureGuestSession()}
    >
      <div className="max-w-3xl mx-auto">
        {/* Progress Stepper: finished steps are buttons that go back */}
        <div className="mb-6 bg-white rounded-2xl p-3 sm:p-4 border border-[var(--color-border)] shadow-xs">
          <Stepper
            currentStep={currentStep}
            onStepClick={goToStep}
            goBackLabel={(label) => t("journeyNav.goBackTo", { step: label })}
          />
        </div>

        <SaveProgressCard
          snapshot={journeySnapshot}
          step={currentStep}
          locked={locked}
          quoteToken={quoteToken}
          addonChanges={addonChanges}
        />

        {/* After an order exists, S1-S4 are read-only: nothing can be changed or re-submitted. */}
        {locked && currentStep < 5 && (
          <div role="status" className="mb-4 rounded-2xl border border-[var(--color-border)] bg-white p-4 text-sm">
            <p className="text-[var(--color-ink)]">{t("journeyNav.orderLocked")}</p>
            <Button type="button" variant="outline" size="md" className="mt-3 min-h-[44px]" onClick={startOver}>
              {t("journeyNav.startNewOrder")}
            </Button>
          </div>
        )}

        {/* V9a: each step fades in. Opacity only, so the fixed bottom button is not trapped. */}
        <div key={currentStep} className={fadeIn}>
          {locked && currentStep < 5 ? (
            <div inert aria-disabled="true" data-testid="journey-readonly">
              {stepBody}
            </div>
          ) : (
            stepBody
          )}
        </div>

        {/* Step 5: Live Installation Tracker & UPI Autopay */}
        {currentStep === 5 && (quoteSelection?.bundle ?? advisorResult?.bundle) && (
          <Step5Tracker
            // The S3 selection (with add-ons) is what gets ordered; the advisor result is the fallback.
            bundle={(quoteSelection?.bundle ?? advisorResult?.bundle)!}
            quoteToken={quoteSelection ? quoteSelection.quoteToken : advisorResult?.quoteToken}
            payYearly={quoteSelection?.payYearly ?? false}
            consentToken={
              kycSummary?.consentToken ||
              (typeof window !== "undefined"
                ? sessionStorage.getItem("accel_sathi_consent_token") || ""
                : "")
            }
            maskedGstin={gstinData?.gstin ? maskGstin(gstinData.gstin) : undefined}
            tradeName={kycSummary?.tradeName || gstinData?.tradeName}
            segment={advisorResult?.profile?.segment}
            onBackToKyc={goBack}
            onOrderPlaced={() => setHasOrder(true)}
            onStartNewOrder={startOver}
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
