"use client";

import React, { useEffect, useState } from "react";
import { useLocale } from "@/context/LocaleContext";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { StickyCTA } from "@/components/ui/StickyCTA";
import {
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ShieldCheck,
  PhoneCall,
  Plus,
  Minus,
} from "lucide-react";
import type { AddonCandidate, BundleResult, BundleItem, HeldProduct } from "@/domain/bundle";
import { changedRuleIds } from "@/domain/bundle";
import type { RankedAlternative } from "@/domain/ranking";
import type { QuoteResult } from "@/domain/quote";
import type { EligibilityReason } from "@/domain/eligibility";
import type { AdvisorResultPayload } from "./Step2Advisor";
import aggregates from "@/data/aggregates.json";
import { ReadAloud } from "./ReadAloud";
import { VerifyPriceLink } from "./VerifyPriceLink";
import { OfferStrip } from "@/components/offers/OfferStrip";
import { PriceHeld } from "@/components/offers/PriceHeld";
import { cartProfileSchema } from "@/lib/cartContract";

/** Profile segment code -> segmentTable.segment label in aggregates.json. */
const SEGMENT_TABLE_LABEL: Record<string, string> = {
  micro: "Micro retail & services",
  prof: "Professional offices",
  multi: "Small multi-site businesses",
  mfg: "Small manufacturers",
};

export interface QuoteSelectionPayload {
  bundle: BundleResult;
  quote: QuoteResult;
  /** Latest signed quote for exactly this bundle; refreshed after every add-on toggle. */
  quoteToken?: string;
  payYearly: boolean;
  spreadSetupFee: boolean;
  /** Add-ons the visitor tapped, kept so S3 looks the same after going back. */
  addedAddons?: AddonCandidate[];
}

/** What is priced on screen right now. */
export type LiveQuote = Pick<QuoteSelectionPayload, "bundle" | "quote" | "quoteToken">;

interface Step3QuoteProps {
  initialResult: AdvisorResultPayload;
  /** The visitor's earlier S3 choices, restored when they come back to this step. */
  initialSelection?: QuoteSelectionPayload;
  onProceedToKyc: (selection: QuoteSelectionPayload) => void;
  onBack: () => void;
  onHandoffClick: () => void;
  /** Reports the bundle and signed quote on screen, at first and after every add-on change. */
  onQuoteChange?: (live: LiveQuote) => void;
  /** Called after each add-on change that the server priced. */
  onAddonChange?: () => void;
}

export function Step3Quote({
  initialResult,
  initialSelection,
  onProceedToKyc,
  onBack,
  onHandoffClick,
  onQuoteChange,
  onAddonChange,
}: Step3QuoteProps) {
  const { t } = useLocale();

  const [bundle, setBundle] = useState<BundleResult>(initialSelection?.bundle ?? initialResult.bundle);
  const [quoteData, setQuoteData] = useState<QuoteResult>(initialSelection?.quote ?? initialResult.quote);
  const [traceId, setTraceId] = useState<string | undefined>(initialResult.traceId);
  const [quoteToken, setQuoteToken] = useState<string | undefined>(initialSelection?.quoteToken ?? initialResult.quoteToken);
  const explanation = initialResult.explanation || "";
  const source = initialResult.source || "template";

  // Toggles
  const [payYearly, setPayYearly] = useState(initialSelection?.payYearly ?? false);
  const [spreadSetupFee, setSpreadSetupFee] = useState(initialSelection?.spreadSetupFee ?? false);

  useEffect(() => {
    onQuoteChange?.({ bundle, quote: quoteData, quoteToken });
  }, [bundle, quoteData, quoteToken, onQuoteChange]);

  // Accordion expands
  const [heldExpanded, setHeldExpanded] = useState(false);
  const [reasonsExpanded, setReasonsExpanded] = useState(true);
  const [whyOpen, setWhyOpen] = useState<Record<string, boolean>>({});
  const [notPickedExpanded, setNotPickedExpanded] = useState(false);

  // Add-ons (from the API) and the rule diff after a toggle
  const [addons, setAddons] = useState<AddonCandidate[]>(initialResult.addons ?? []);
  const [addedAddons, setAddedAddons] = useState<AddonCandidate[]>(initialSelection?.addedAddons ?? []);
  const [ruleChange, setRuleChange] = useState<string[] | null>(null);
  const [addonBusy, setAddonBusy] = useState(false);
  const [addonError, setAddonError] = useState(false);

  // Currency formatter
  const formatInr = (n: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(n);

  // Calculate pricing
  const baseMonthly = bundle?.monthlyTotalInr || 999;
  const oneTimeSetup = bundle?.oneTimeSetupInr || 0;
  const contractMonths = bundle?.maxContractMonths || 12;

  // Yearly option: the discounted figure comes from the server quote, never computed here
  const yearlyPlan = quoteData.yearlyPlan;
  const effectiveMonthly = payYearly ? yearlyPlan.monthlyEquivalentInr : baseMonthly;

  // Spread setup fee option
  const spreadMonthlyAddition =
    spreadSetupFee && oneTimeSetup > 0 && contractMonths > 0
      ? Math.round(oneTimeSetup / contractMonths)
      : 0;

  const finalMonthlyDisplay = effectiveMonthly + spreadMonthlyAddition;

  // Segment spend context (aggregates.json segmentTable)
  const segmentCode = initialResult.profile?.segment;
  const segmentRow = segmentCode
    ? aggregates.segmentTable.find((r) => r.segment === SEGMENT_TABLE_LABEL[segmentCode])
    : undefined;

  // "Why this one?": ranking slots whose winner is in this bundle (all numbers from bundle.ranking)
  const rankingByWinner = new Map<string, RankedAlternative[]>();
  for (const ranked of Object.values(bundle.ranking ?? {})) {
    if (ranked.length >= 2) rankingByWinner.set(ranked[0].productId, ranked);
  }
  const notSelected = bundle.notSelected ?? [];

  // Add-ons come only from the API (catalogue slots + eligibility + R_DEP disclosure).
  // Cards the user added stay visible (as the API described them) so they can be removed.
  const offered = addons.filter((a) => !addedAddons.some((s) => s.productId === a.productId));
  const addonCards = [
    ...addedAddons.map((a) => ({ addon: a, selected: true })),
    ...offered.map((a) => ({ addon: a, selected: false })),
  ];

  async function handleToggleAddon(addon: AddonCandidate, selected: boolean) {
    const currentItemIds = (bundle.items || []).map((i: BundleItem) => i.productId);
    let nextProductIds: string[];

    if (selected) {
      // Remove the add-on and anything R_DEP added only for it; a re-quote re-adds a
      // prerequisite that another item still needs.
      const addedFor = new Set(
        bundle.additionsForDependency.filter((d) => d.addedFor === addon.productId).map((d) => d.productId),
      );
      nextProductIds = currentItemIds.filter((id) => id !== addon.productId && !addedFor.has(id));
    } else {
      nextProductIds = [...currentItemIds, addon.productId];
    }

    setAddonBusy(true);
    setAddonError(false);
    try {
      const res = await fetch("/api/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          profile: initialResult?.profile || {},
          needs: { productIds: nextProductIds },
        }),
      });

      const data = await res.json();
      if (data.ok) {
        const nextBundle = data.bundle as BundleResult;
        setRuleChange(changedRuleIds(bundle, nextBundle));
        setBundle(nextBundle);
        setQuoteData(data.quote);
        setQuoteToken(typeof data.quoteToken === "string" ? data.quoteToken : undefined);
        if (typeof data.traceId === "string") setTraceId(data.traceId);
        setAddons(Array.isArray(data.addons) ? data.addons : []);
        setAddedAddons((prev) =>
          selected ? prev.filter((a) => a.productId !== addon.productId) : [...prev, addon],
        );
        onAddonChange?.();
      } else {
        setAddonError(true);
      }
    } catch {
      // Keep existing bundle on error
      setAddonError(true);
    } finally {
      setAddonBusy(false);
    }
  }

  return (
    <div className="w-full max-w-2xl mx-auto animate-fade-in pb-[calc(var(--sticky-cta-height)+env(safe-area-inset-bottom)+1rem)] md:pb-8">
      {/* Top Banner / Explanation */}
      <div className="bg-white rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 sm:p-5 shadow-sm mb-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--color-brand)]" />
            <h2 className="text-base sm:text-lg font-bold text-[var(--color-ink)]">
              {t("quoteUi.title")}
            </h2>
          </div>
          <Pill variant="simulated" className="text-[10px]">
            {source === "ai" ? t("common.sourceAi") : t("common.sourceTemplate")}
          </Pill>
        </div>

        {explanation && (
          <p className="text-sm text-[var(--color-ink)] leading-relaxed bg-[var(--color-background)] rounded-xl p-3.5 border border-[var(--color-border)]">
            {explanation}
          </p>
        )}
      </div>

      {/* Sathi Receipt Card */}
      <div className="bg-white rounded-[var(--radius-card)] border border-[var(--color-border)] shadow-sm overflow-hidden mb-5">
        {/* Receipt Header with Transparent Price */}
        <div className="bg-[var(--color-brand-tint)] px-5 py-4 border-b border-[var(--color-border)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wider">
              {t("quoteUi.priceLabel")}
            </span>
            {payYearly && (
              <span className="text-[11px] font-bold text-[var(--color-brand)] bg-white px-2 py-0.5 rounded-full border border-[var(--color-brand)]">
                {t("quoteUi.yearlyBadge", { percent: yearlyPlan.discountPercent })}
              </span>
            )}
          </div>

          {segmentCode && segmentRow && (
            <p className="mt-1 text-xs text-[var(--color-muted)]" data-testid="segment-spend">
              {t("receipt.spendLine", {
                segment: t(`receipt.segment_${segmentCode}`),
                amount: formatInr(segmentRow.avgMonthlyBundleInr),
              })}
            </p>
          )}

          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-3xl sm:text-4xl font-extrabold text-[var(--color-ink)]" data-testid="monthly-total">
              {formatInr(finalMonthlyDisplay)}
            </span>
            <span className="text-sm text-[var(--color-muted)] font-medium">{t("quoteUi.perMonth")}</span>
          </div>

          <ReadAloud
            total={formatInr(finalMonthlyDisplay)}
            items={(bundle.items || []).map((i: BundleItem) => i.productName)}
          />

          {traceId && (
            <p className="mt-1 text-[11px] text-[var(--color-muted)]" data-testid="decision-trace">
              {t("receipt.decisionTrace")}: <span className="font-mono">{traceId.slice(0, 8)}</span>
            </p>
          )}

          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--color-muted)]">
            <span>
              {oneTimeSetup === 0 || spreadSetupFee
                ? t("quoteUi.setupUpfront", { amount: formatInr(0) })
                : t("quoteUi.setupOneTime", { amount: formatInr(oneTimeSetup) })}
            </span>
            <span>·</span>
            <span>{t("quoteUi.term", { months: contractMonths })}</span>
            <span>·</span>
            <span className="text-[var(--color-success)] font-semibold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              {t("quoteUi.noHidden")}
            </span>
          </div>

          <PriceHeld quoteToken={quoteToken} />
          <OfferStrip
            productIds={bundle.items.map((item) => item.productId)}
            profile={cartProfileSchema.safeParse({ gstinStatus: null, ...initialResult.profile }).data}
          />
          {quoteToken && <VerifyPriceLink quoteToken={quoteToken} />}
        </div>

        {/* Pricing Toggles */}
        <div className="p-4 sm:p-5 border-b border-[var(--color-border)] bg-gray-50/50 space-y-3">
          {/* Toggle: Pay Yearly */}
          <label className="flex items-center justify-between cursor-pointer">
            <div className="pr-4">
              <span className="text-sm font-semibold text-[var(--color-ink)] block">
                {t("quoteUi.payYearly", { percent: yearlyPlan.discountPercent })}
              </span>
              <span className="text-xs text-[var(--color-muted)] block">
                {t("quoteUi.payYearlyNote", { amount: formatInr(yearlyPlan.monthlyEquivalentInr) })}
              </span>
            </div>
            <input
              type="checkbox"
              checked={payYearly}
              onChange={(e) => setPayYearly(e.target.checked)}
              className="w-5 h-5 accent-[var(--color-brand)] rounded cursor-pointer"
            />
          </label>

          {/* Toggle: Spread Setup Fee */}
          {oneTimeSetup > 0 && (
            <label className="flex items-center justify-between cursor-pointer pt-2 border-t border-[var(--color-border)]">
              <div className="pr-4">
                <span className="text-sm font-semibold text-[var(--color-ink)] block">
                  {t("quoteUi.spreadTitle")}
                </span>
                <span className="text-xs text-[var(--color-muted)] block">
                  {t("quoteUi.spreadNote", {
                    monthly: formatInr(Math.round(oneTimeSetup / contractMonths)),
                    amount: formatInr(oneTimeSetup),
                  })}
                </span>
              </div>
              <input
                type="checkbox"
                checked={spreadSetupFee}
                onChange={(e) => setSpreadSetupFee(e.target.checked)}
                className="w-5 h-5 accent-[var(--color-brand)] rounded cursor-pointer"
              />
            </label>
          )}
        </div>

        {/* Included Items Accordion */}
        <div className="p-4 sm:p-5">
          <button
            type="button"
            onClick={() => setReasonsExpanded(!reasonsExpanded)}
            className="w-full flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--color-muted)] mb-3"
          >
            <span>{t("quoteUi.includedTitle", { count: bundle?.items?.length || 0 })}</span>
            {reasonsExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {reasonsExpanded && (
            <ul className="divide-y divide-[var(--color-border)]">
              {(bundle.items || []).map((item: BundleItem) => (
                <li key={item.productId} className="py-3 flex items-start justify-between gap-3" data-testid={`receipt-line-${item.productId}`}>
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[var(--color-success)] flex-shrink-0 mt-0.5" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[var(--color-ink)]">
                          {item.productName}
                        </span>
                        {item.quantity > 1 && (
                          <span className="text-[11px] font-semibold bg-gray-100 text-[var(--color-muted)] px-1.5 py-0.2 rounded">
                            x{item.quantity} {item.unit}
                          </span>
                        )}
                        {item.isDependencyAddition && (
                          <span className="text-[10px] bg-blue-50 text-blue-700 font-semibold px-1.5 py-0.5 rounded">
                            {t("quoteUi.autoAdded")}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--color-muted)] mt-0.5 leading-normal">
                        {item.reason}
                      </p>
                      {rankingByWinner.has(item.productId) && (
                        <WhyThisOne
                          ranked={rankingByWinner.get(item.productId)!}
                          open={!!whyOpen[item.productId]}
                          onToggle={() =>
                            setWhyOpen((prev) => ({ ...prev, [item.productId]: !prev[item.productId] }))
                          }
                          formatInr={formatInr}
                        />
                      )}
                    </div>
                  </div>

                  <span className="text-sm font-bold text-[var(--color-ink)] whitespace-nowrap" data-testid="line-amount">
                    {t("quoteUi.perMo", { amount: formatInr(item.totalMonthlyInr) })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Not picked for your business type */}
        {notSelected.length > 0 && (
          <div className="p-4 sm:p-5 border-t border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => setNotPickedExpanded(!notPickedExpanded)}
              aria-expanded={notPickedExpanded}
              className="w-full min-h-[44px] flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--color-muted)]"
            >
              <span>
                {t("receipt.notPickedTitle")} ({notSelected.length})
              </span>
              {notPickedExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {notPickedExpanded && (
              <ul className="mt-2 space-y-2 text-xs">
                {notSelected.map((n) => (
                  <li key={n.productId} className="p-2.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)]">
                    <span className="font-semibold text-[var(--color-ink)] block">{n.productName}</span>
                    <span className="text-[var(--color-muted)] block mt-0.5">
                      {n.reason.replace(/\s*You can still add it\.?$/i, "")} {t("receipt.notPickedNote")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Held Back Products Accordion */}
        {bundle.held && bundle.held.length > 0 && (
          <div className="p-4 sm:p-5 border-t border-[var(--color-border)] bg-gray-50/50">
            <button
              type="button"
              onClick={() => setHeldExpanded(!heldExpanded)}
              className="w-full flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--color-muted)]"
            >
              <span className="flex items-center gap-1.5 text-amber-800">
                <AlertCircle className="w-3.5 h-3.5" />
                {t("quoteUi.heldTitle", { count: bundle.held.length })}
              </span>
              {heldExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {heldExpanded && (
              <ul className="mt-3 space-y-2 text-xs">
                {bundle.held.map((item: HeldProduct) => (
                  <li
                    key={item.productId}
                    className="p-2.5 rounded-lg bg-white border border-gray-200 text-gray-700"
                  >
                    <span className="font-semibold text-gray-900 block">{item.productName}</span>
                    <span className="text-amber-700 block mt-0.5">
                      {item.reasons?.map((r: EligibilityReason) => `${r.ruleId}: ${r.message}`).join(", ") ||
                        t("quoteUi.heldFallback")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Receipt footer: R7 attack panel. New tab, so the journey in this tab is kept. */}
        <div className="px-4 sm:px-5 py-2 border-t border-[var(--color-border)]">
          <a
            href="/break-it"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="break-it-link"
            className="inline-flex items-center min-h-[44px] text-xs font-semibold text-[var(--color-ink)] underline underline-offset-2 hover:text-[var(--color-brand)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-brand)] rounded"
          >
            {t("receipt.breakItLink")}
          </a>
        </div>
      </div>

      {/* Add-ons Selector */}
      <div className="bg-white rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 sm:p-5 shadow-sm mb-6">
        <h3 className="text-sm font-bold text-[var(--color-ink)] mb-1">
          {t("quoteUi.addonsTitle")}
        </h3>
        <p className="text-xs text-[var(--color-muted)] mb-3">
          {t("quoteUi.addonsDesc")}
        </p>

        {ruleChange && (
          <p className="text-xs font-semibold text-[var(--color-ink)] mb-3" data-testid="rules-updated" aria-live="polite">
            {ruleChange.length > 0
              ? t("receipt.rulesUpdated", { rules: ruleChange.join(", ") })
              : t("receipt.rulesUnchanged")}
          </p>
        )}
        {addonError && (
          <p className="text-xs text-[var(--color-danger)] mb-3" role="alert">
            {t("receipt.addonError")}
          </p>
        )}

        {addonCards.length === 0 ? (
          <p className="text-xs text-[var(--color-muted)]">{t("receipt.addonsEmpty")}</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {addonCards.map(({ addon, selected: isSelected }) => (
              <button
                key={addon.productId}
                type="button"
                onClick={() => handleToggleAddon(addon, isSelected)}
                disabled={addonBusy}
                aria-pressed={isSelected}
                data-testid={`addon-${addon.productId}`}
                className={`p-3 rounded-xl border-2 text-left transition-all flex items-start justify-between min-h-[52px] disabled:opacity-60 ${
                  isSelected
                    ? "border-[var(--color-brand)] bg-[var(--color-brand-tint)] text-[var(--color-brand)]"
                    : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:border-gray-300"
                }`}
              >
                <div className="pr-2">
                  <div className="text-xs font-bold leading-tight" data-testid="addon-name">
                    {addon.productName}
                  </div>
                  <p className="text-[11px] text-[var(--color-muted)] mt-0.5" data-testid="addon-price">
                    {t("receipt.addonPrice", {
                      total: formatInr(addon.addedMonthlyInr),
                      price: formatInr(addon.unitPriceInr),
                      unit: addon.unit,
                      qty: addon.quantity,
                    })}
                  </p>
                  {addon.alsoAdds && (
                    <p className="text-[11px] font-semibold text-[var(--color-warning)] mt-0.5" data-testid="addon-also-adds">
                      {t("receipt.addonAlsoAdds", {
                        name: addon.alsoAdds.productName,
                        price: formatInr(addon.alsoAdds.monthlyInr),
                      })}
                    </p>
                  )}
                  {/* Disclose every effect of the tap before it happens: setup fee and term. */}
                  {addon.addedSetupInr > 0 && (
                    <p className="text-[11px] font-semibold text-[var(--color-warning)] mt-0.5" data-testid="addon-setup">
                      {t("receipt.addonSetup", { amount: formatInr(addon.addedSetupInr) })}
                    </p>
                  )}
                  {addon.contractMonthsAfter > addon.contractMonthsNow && (
                    <p className="text-[11px] font-semibold text-[var(--color-warning)] mt-0.5" data-testid="addon-term">
                      {t("receipt.addonTerm", { after: addon.contractMonthsAfter, now: addon.contractMonthsNow })}
                    </p>
                  )}
                </div>

                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${
                    isSelected
                      ? "bg-[var(--color-brand)] text-white"
                      : "bg-gray-100 text-gray-500"
                  }`}
                >
                  {isSelected ? <Minus className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Desktop / In-flow Navigation */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={onBack}
          className="w-full sm:w-auto min-h-[48px] px-6"
        >
          {t("common.back")}
        </Button>

        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={() => onProceedToKyc({ bundle, quote: quoteData, quoteToken, payYearly, spreadSetupFee, addedAddons })}
          className="w-full sm:flex-1 min-h-[48px]"
        >
          {t("quoteUi.cta", { step: 4 })}
        </Button>

        <button
          type="button"
          onClick={onHandoffClick}
          data-testid="handoff-link"
          className="text-xs text-[var(--color-muted)] hover:text-[var(--color-brand)] underline py-2 sm:py-0 flex items-center gap-1"
        >
          <PhoneCall className="w-3 h-3" />
          <span>{t("quoteUi.wantPerson")}</span>
        </button>
      </div>

      {/* Mobile Sticky CTA */}
      <StickyCTA
        label={t("quoteUi.cta", { step: 4 })}
        onClick={() => onProceedToKyc({ bundle, quote: quoteData, quoteToken, payYearly, spreadSetupFee, addedAddons })}
      />
    </div>
  );
}

interface WhyThisOneProps {
  ranked: RankedAlternative[];
  open: boolean;
  onToggle: () => void;
  formatInr: (n: number) => string;
}

/** Collapsible "Why this one?" row. Every number is read from bundle.ranking; no AI. */
function WhyThisOne({ ranked, open, onToggle, formatInr }: WhyThisOneProps) {
  const { t } = useLocale();
  const winner = ranked[0];
  const others = ranked.slice(1);
  const panelId = `why-${winner.productId}`;

  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className="min-h-[44px] inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-brand)] underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-brand)]"
      >
        {t("receipt.whyThisOne")}
        {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>
      {open && (
        <div id={panelId} className="pb-2 text-xs text-[var(--color-muted)]">
          <p className="font-semibold text-[var(--color-ink)]">
            {t("receipt.winnerScore", { score: winner.closeness.toFixed(2), count: ranked.length })}
          </p>
          <p className="mt-1.5 font-semibold">{t("receipt.otherOptions")}</p>
          <ul className="mt-1 space-y-1">
            {others.map((alt) => (
              <li key={alt.productId}>
                {t("receipt.optionLine", {
                  name: alt.productName ?? alt.productId,
                  price: formatInr(alt.breakdown.price.raw),
                  days: alt.breakdown.installSpeed.raw,
                  fit: t(alt.breakdown.segmentFit.raw === 1 ? "receipt.fitYes" : "receipt.fitNo"),
                  score: alt.closeness.toFixed(2),
                })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
