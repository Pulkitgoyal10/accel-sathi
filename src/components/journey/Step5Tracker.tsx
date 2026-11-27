"use client";

import React, { useState, useEffect, useTransition } from "react";
import { RouteTracker } from "@/components/orders/RouteTracker";
import {
  CheckCircle2,
  Clock,
  MessageSquare,
  PhoneCall,
  Sparkles,
  ArrowLeft,
  Copy,
  Check,
  ShieldCheck,
  CreditCard,
  Zap,
  Building2,
  Package
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { useLocale } from "@/context/LocaleContext";
import type { BundleResult } from "@/domain/bundle";
import type { TrackerTimeline } from "@/domain/tracker";
import { postOrder } from "@/lib/orderKey";

interface Step5TrackerProps {
  /** For display only. The order price is recomputed on the server from quoteToken. */
  bundle: BundleResult;
  /** Signed quote from S3. The only thing the order is built from. */
  quoteToken?: string;
  payYearly?: boolean;
  consentToken: string;
  maskedGstin?: string;
  tradeName?: string;
  /** Business segment (micro|prof|multi|mfg), sent only for the anonymous demand signal. */
  segment?: string;
  onBackToKyc: () => void;
  /** Called once an order exists (placed now, or restored from this tab). */
  onOrderPlaced?: () => void;
  /** Clears the journey and returns to S1. Shown instead of "Back to KYC" once an order exists. */
  onStartNewOrder?: () => void;
  onHandoffClick: () => void;
}

interface OrderResponseData {

  /** Set only when the order was stored on an account: where to pay it (Simulated). */

  payUrl?: string;
  orderId: string;
  orderToken: string;
  tracker: TrackerTimeline;
  monthlyTotalInr: number;
  setupFeeInr: number;
  contractMonths: number;
}

export function Step5Tracker({
  bundle,
  quoteToken,
  payYearly = false,
  consentToken,
  maskedGstin,
  tradeName,
  segment,
  onBackToKyc,
  onOrderPlaced,
  onStartNewOrder,
  onHandoffClick: _onHandoffClick
}: Step5TrackerProps) {
  const { t } = useLocale();
  const [, startTransition] = useTransition();

  // State: whether order has been authorized & placed
  const [orderData, setOrderData] = useState<OrderResponseData | null>(null);
  const [isPlacingOrder, setIsPlacingOrder] = useState<boolean>(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  // UPI Mandate State (Simulated)
  const [simulatedVpa, setSimulatedVpa] = useState<string>("business@okhdfcbank");
  const [selectedBank, setSelectedBank] = useState<string>("HDFC Bank");
  const [mandateAgreed, setMandateAgreed] = useState<boolean>(true);

  // Demo speed simulation
  const [isDemoSpeed, setIsDemoSpeed] = useState<boolean>(false);
  const [activeMilestoneIndex, setActiveMilestoneIndex] = useState<number>(0);
  const [copiedOrderId, setCopiedOrderId] = useState<boolean>(false);

  // 2-Hour callback state
  const [isCallingHandoff, setIsCallingHandoff] = useState<boolean>(false);
  const [callbackConfirmed, setCallbackConfirmed] = useState<boolean>(false);

  // Check sessionStorage for previous order in this session
  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = sessionStorage.getItem("accel_sathi_order");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (parsed?.orderId && parsed?.tracker) {
            setOrderData(parsed);
            onOrderPlaced?.();
          }
        } catch {}
      }
    }
    // Runs once on mount; the callback only reports a restored order to the journey page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Demo speed timer: cycles through milestones 0 -> 1 -> 2 -> 3 every 2.5 seconds
  useEffect(() => {
    if (!isDemoSpeed || !orderData) return;

    const interval = setInterval(() => {
      setActiveMilestoneIndex((prev) => {
        if (prev >= 3) {
          setIsDemoSpeed(false);
          return 3;
        }
        return prev + 1;
      });
    }, 2400);

    return () => clearInterval(interval);
  }, [isDemoSpeed, orderData]);

  // Handle Authorizing UPI Mandate and Placing Order
  async function handleAuthorizeAndOrder() {
    setIsPlacingOrder(true);
    setOrderError(null);

    if (!quoteToken) {
      setOrderError(t("step5_tracker.quoteExpired", { step: 3 }));
      setIsPlacingOrder(false);
      return;
    }

    try {
      // Tokens and enums only: never a price, product list or identifier mask.
      const { res, json: data } = await postOrder<OrderResponseData & { ok?: boolean; message?: string }>({
        consentToken,
        quoteToken,
        yearly: payYearly,
        segment: segment || undefined,
      });

      if (res.ok && data.ok) {
        const orderSummary: OrderResponseData = {
          orderId: data.orderId,
          orderToken: data.orderToken,
          tracker: data.tracker,
          // Server-recomputed figures from the signed order, not the client's copy.
          monthlyTotalInr: data.monthlyTotalInr,
          setupFeeInr: data.setupFeeInr,
          contractMonths: data.contractMonths,
          payUrl: data.payUrl
        };

        setOrderData(orderSummary);
        onOrderPlaced?.();
        if (typeof window !== "undefined") {
          sessionStorage.setItem("accel_sathi_order", JSON.stringify(orderSummary));
        }
      } else {
        setOrderError(data.message || t("step5_tracker.orderFailed"));
      }
    } catch {
      setOrderError(t("step5_tracker.networkError"));
    } finally {
      setIsPlacingOrder(false);
    }
  }

  // Handle One-Tap Callback
  async function handleOneTapCallback() {
    setIsCallingHandoff(true);
    try {
      const res = await fetch("/api/handoff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lang: "en",
          reason: "Live Order Tracker Assistance (1-Tap Callback)"
        })
      });
      if (res.ok) {
        // Save to sessionStorage for /console hand-off queue
        if (typeof window !== "undefined") {
          try {
            const existing = JSON.parse(sessionStorage.getItem("accel_sathi_callbacks") || "[]");
            const newCb = {
              id: `CB-${Math.floor(1000 + Math.random() * 9000)}`,
              timestamp: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
              reason: "Live Order Tracker Assistance (1-Tap Callback)",
              lang: "EN",
              channel: `Tracker (${orderData?.orderId || "Active Order"})`,
              status: "Pending",
              slaMinutes: 120,
            };
            sessionStorage.setItem("accel_sathi_callbacks", JSON.stringify([newCb, ...existing]));
          } catch {}
        }

        startTransition(() => {
          setCallbackConfirmed(true);
        });
      }
    } catch {} finally {
      setIsCallingHandoff(false);
    }
  }

  function handleCopyOrderId() {
    if (!orderData?.orderId) return;
    navigator.clipboard.writeText(orderData.orderId);
    setCopiedOrderId(true);
    setTimeout(() => setCopiedOrderId(false), 2000);
  }

  function triggerDemoSpeed() {
    setActiveMilestoneIndex(0);
    setIsDemoSpeed(true);
  }

  // ───────────────────────────────────────────────────────────────────────────
  // VIEW 1: SIMULATED UPI AUTOPAY MANDATE CARD (Before Order Placement)
  // ───────────────────────────────────────────────────────────────────────────
  if (!orderData) {
    return (
      <div className="w-full max-w-lg mx-auto space-y-4 animate-in fade-in duration-300">
        <div className="bg-white rounded-2xl border border-[#E3E6EC] p-5 sm:p-6 shadow-sm">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-[#FDECEF] text-[#E4002B]">
                <CreditCard className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-[#0F1A2E]">
                  {t("upi_mandate.title")}
                </h2>
                <p className="text-xs text-[#5B6475]">
                  {t("upi_mandate.subtitle")}
                </p>
              </div>
            </div>
            <Pill variant="simulated" label={t("common.simulatedTag")} />
          </div>

          {/* Amount Breakdown Card */}
          <div className="my-4 p-4 rounded-xl bg-[#F4F5F8] border border-[#E3E6EC] space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#5B6475]">
                {t("upi_mandate.monthlyAmount")}
              </span>
              <strong className="text-base font-bold text-[#0F1A2E]">
                {t("quoteUi.perMo", { amount: `₹${bundle.monthlyTotalInr.toLocaleString("en-IN")}` })}
              </strong>
            </div>

            <div className="flex items-center justify-between text-xs text-[#5B6475] pt-2 border-t border-[#E3E6EC]">
              <span>{t("upi_mandate.setupAmount")}</span>
              <span className="font-semibold text-[#12805C]">
                {bundle.oneTimeSetupInr === 0 ? t("step5_tracker.waived", { amount: "₹0" }) : `₹${bundle.oneTimeSetupInr}`}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs text-[#5B6475]">
              <span>{t("step5_tracker.contractPeriod")}</span>
              <span className="font-semibold text-[#0F1A2E]">
                {t("step5_tracker.monthsCount", { n: bundle.maxContractMonths })}
              </span>
            </div>
          </div>

          {/* Simulated Payment Inputs (No Real Credential Storage) */}
          <div className="space-y-3 my-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F1A2E] mb-1">
                {t("step5_tracker.upiLabel")} · <span className="font-normal text-[#5B6475]">{t("common.simulatedTag")}</span>
              </label>
              <input
                type="text"
                value={simulatedVpa}
                onChange={(e) => setSimulatedVpa(e.target.value)}
                placeholder="e.g. yourbusiness@upi"
                className="w-full text-xs px-3 py-2.5 rounded-xl border border-[#E3E6EC] bg-white text-[#0F1A2E] focus:outline-none focus:ring-2 focus:ring-[#E4002B] min-h-[44px]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F1A2E] mb-1">
                {t("step5_tracker.issuingBank")}
              </label>
              <select
                value={selectedBank}
                onChange={(e) => setSelectedBank(e.target.value)}
                className="w-full text-xs px-3 py-2 rounded-xl border border-[#E3E6EC] bg-white text-[#0F1A2E] focus:outline-none focus:ring-2 focus:ring-[#E4002B] min-h-[44px]"
              >
                <option value="HDFC Bank">HDFC Bank · Primary Current Account</option>
                <option value="State Bank of India">State Bank of India · Current Account</option>
                <option value="ICICI Bank">ICICI Bank · Corporate Banking</option>
                <option value="Axis Bank">Axis Bank · Small Business Account</option>
                <option value="Punjab National Bank">Punjab National Bank</option>
              </select>
            </div>
          </div>

          {/* Trust & Zero Deduction Guarantee */}
          <div className="p-3 rounded-xl bg-[#F0FDF4] border border-[#12805C]/20 flex items-start gap-2.5 my-4">
            <ShieldCheck className="w-4 h-4 text-[#12805C] shrink-0 mt-0.5" />
            <p className="text-xs text-[#0F1A2E] leading-relaxed">
              <strong className="font-semibold text-[#12805C]">{t("step5_tracker.noBillShock")} </strong>
              {t("upi_mandate.termsNote")}
            </p>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[#E3E6EC] cursor-pointer hover:bg-[#F9FAFB] transition-colors mb-4">
            <input
              type="checkbox"
              checked={mandateAgreed}
              onChange={(e) => setMandateAgreed(e.target.checked)}
              className="w-4 h-4 mt-0.5 rounded border-[#E3E6EC] text-[#E4002B] focus:ring-[#E4002B] accent-[#E4002B]"
            />
            <span className="text-xs text-[#0F1A2E] leading-relaxed">
              {(() => {
                const [before, after] = t("step5_tracker.authorizeLine").split("{amount}");
                return (
                  <>
                    {before}
                    <strong>₹{bundle.monthlyTotalInr.toLocaleString("en-IN")}</strong>
                    {after}
                  </>
                );
              })()}
            </span>
          </label>

          {orderError && (
            <div className="p-3 mb-4 rounded-xl bg-[#FDECEF] border border-[#E4002B]/20 text-xs text-[#E4002B]">
              {orderError}
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-2 flex flex-col gap-2.5">
            <Button
              id="btn-authorize-mandate"
              variant="primary"
              size="lg"
              disabled={!mandateAgreed || isPlacingOrder}
              onClick={handleAuthorizeAndOrder}
              className="w-full text-base font-bold shadow-md bg-[#E4002B] hover:bg-[#C62828] text-white"
            >
              {isPlacingOrder ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  {t("step5_tracker.registering")}
                </span>
              ) : (
                <span className="flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  {t("upi_mandate.btnAuthorize")}
                </span>
              )}
            </Button>

            <Button
              variant="outline"
              size="md"
              onClick={onBackToKyc}
              className="w-full text-xs text-[#5B6475]"
            >
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              {t("step5_tracker.btnBackKyc")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // VIEW 2: LIVE ORDER TRACKER & VERTICAL TIMELINE
  // ───────────────────────────────────────────────────────────────────────────
  const milestones = [
    {
      stageId: "order_placed",
      title: t("step5_tracker.milestone1"),
      desc: t("step5_tracker.milestone1_desc"),
      dayLabel: "Day 0 (2026-07-15)",
      whatsappMsg: `Airtel Sathi: Your order ${orderData.orderId} is confirmed! Digital consent token issued under DPDP Act 2023. Track live status anytime.`,
      isDone: true
    },
    {
      stageId: "docs_verified",
      title: t("step5_tracker.milestone2"),
      desc: t("step5_tracker.milestone2_desc"),
      dayLabel: "Day 0 to 1 (2026-07-16)",
      whatsappMsg: `Airtel Sathi: Business KYC documents verified against official registry. Optical fibre line capacity confirmed for ${tradeName || "your premises"}.`,
      isDone: activeMilestoneIndex >= 1
    },
    {
      stageId: "install_booked",
      title: t("step5_tracker.milestone3"),
      desc: t("step5_tracker.milestone3_desc"),
      dayLabel: "Day 2 (2026-07-17)",
      whatsappMsg: `Airtel Sathi: Dedicated enterprise installation engineer booked for visit on Day 2. Hardware and router dispatched.`,
      isDone: activeMilestoneIndex >= 2
    },
    {
      stageId: "line_live",
      title: t("step5_tracker.milestone4"),
      desc: t("step5_tracker.milestone4_desc"),
      dayLabel: `Day ${bundle.maxTypicalInstallDays} (2026-07-20 to 2026-07-23)`,
      whatsappMsg: `Airtel Sathi: Optical line active and speed certified! Your monthly billing starts today at ₹${orderData.monthlyTotalInr.toLocaleString("en-IN")}.`,
      isDone: activeMilestoneIndex >= 3
    }
  ];

  return (
    <div className="w-full max-w-xl mx-auto space-y-4 animate-in fade-in duration-300">
      {/* Order Confirmed Banner */}
      <div className="bg-white rounded-2xl border border-[#E3E6EC] p-5 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-[#F0FDF4] text-[#12805C] flex items-center justify-center font-bold text-lg">
              ✓
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#0F1A2E]">
                {t("step5_tracker.title")}
              </h1>
              <p className="text-xs text-[#5B6475]">
                {t("step5_tracker.subtitle")}
              </p>
            </div>
          </div>
          <Pill variant="simulated" label={t("step5_tracker.simulatedTracker")} />
        </div>

        {orderData.payUrl && (
          <a
            href={orderData.payUrl}
            className="mt-3 flex min-h-[48px] items-center justify-center rounded-xl bg-[#E4002B] px-4 text-sm font-bold text-white"
            data-testid="journey-pay"
          >
            {t("order.payNow")}
          </a>
        )}

        {/* Order Reference Badge with Copy */}
        <div className="my-4 p-3.5 rounded-xl bg-[#F4F5F8] border border-[#E3E6EC] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-[#5B6475] uppercase tracking-wider block">
              {t("step5_tracker.refNumber")}
            </span>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-base font-mono font-bold text-[#0F1A2E]">
                {orderData.orderId}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">
                {t("step5_tracker.active")}
              </span>
            </div>
          </div>

          <button
            onClick={handleCopyOrderId}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E6EC] bg-white text-xs text-[#0F1A2E] hover:bg-gray-50 transition-colors min-h-[44px] min-w-[44px] justify-center"
          >
            {copiedOrderId ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#12805C]" />
                <span className="text-[#12805C] font-semibold">{t("step5_tracker.copied")}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#5B6475]" />
                <span>{t("step5_tracker.copy")}</span>
              </>
            )}
          </button>
        </div>

        {/* Masked Order Summary */}
        <div className="p-3.5 rounded-xl border border-[#E3E6EC] bg-white space-y-2.5 text-xs text-[#0F1A2E] mb-4">
          <div className="flex items-center justify-between font-semibold">
            <span className="flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#E4002B]" />
              {tradeName || t("step5_tracker.yourEnterprise")}
            </span>
            <span className="text-[#5B6475]">
              {maskedGstin ? `GSTIN: ${maskedGstin}` : t("step5_tracker.gstFreeProduct")}
            </span>
          </div>

          <div className="pt-2 border-t border-[#E3E6EC] flex items-center justify-between text-xs">
            <span className="flex items-center gap-1 text-[#5B6475]">
              <Package className="w-3.5 h-3.5 text-[#5B6475]" />
              {t(bundle.items.length > 1 ? "step5_tracker.productsTermMany" : "step5_tracker.productsTermOne", {
                count: bundle.items.length,
                months: bundle.maxContractMonths,
              })}
            </span>
            <span className="font-bold text-sm text-[#0F1A2E]">
              {t("quoteUi.perMo", { amount: `₹${orderData.monthlyTotalInr.toLocaleString("en-IN")}` })}
            </span>
          </div>
        </div>

        {/* Demo Speed Controller */}
        <div className="p-3 rounded-xl bg-[#FDECEF] border border-[#E4002B]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#E4002B] shrink-0" />
            <div>
              <p className="text-xs font-bold text-[#0F1A2E]">
                {isDemoSpeed ? t("step5_tracker.demoSpeedActive") : t("step5_tracker.accelerated")}
              </p>
              <p className="text-[11px] text-[#5B6475]">
                {t("step5_tracker.compresses")}
              </p>
            </div>
          </div>

          <Button
            id="btn-demo-speed"
            variant="outline"
            size="sm"
            onClick={triggerDemoSpeed}
            disabled={isDemoSpeed}
            className="text-xs font-semibold bg-white border-[#E4002B] text-[#E4002B] hover:bg-[#FDECEF] min-h-[44px]"
          >
            <Sparkles className="w-3.5 h-3.5 mr-1" />
            {t("step5_tracker.demoSpeedBtn")}
          </Button>
        </div>
      </div>

      {/* Vertical Timeline */}
      <div className="bg-white rounded-2xl border border-[#E3E6EC] p-5 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-[#0F1A2E] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#E4002B]" />
            {t("step5_tracker.milestonesTitle")}
          </h3>
          <span className="text-xs font-semibold text-[#12805C]">
            {t("step5_tracker.target", { range: orderData.tracker.rangeLabel })}
          </span>
        </div>

        <div className="mb-5">
          <RouteTracker stage={activeMilestoneIndex} />
        </div>

        <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-[#E3E6EC]">
          {milestones.map((m, index) => {
            const isCurrent = activeMilestoneIndex === index;
            return (
              <div key={m.stageId} className="relative group">
                {/* Node icon */}
                <div
                  className={`absolute -left-6 top-0.5 w-5 h-5 rounded-full flex items-center justify-center text-xs transition-all ${
                    m.isDone
                      ? "bg-[#12805C] text-white shadow-sm ring-4 ring-emerald-50"
                      : isCurrent
                      ? "bg-[#E4002B] text-white ring-4 ring-red-100 animate-pulse"
                      : "bg-[#E3E6EC] text-[#5B6475]"
                  }`}
                >
                  {m.isDone ? "✓" : index + 1}
                </div>

                {/* Milestone details */}
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h4
                      className={`text-xs font-bold ${
                        m.isDone ? "text-[#0F1A2E]" : isCurrent ? "text-[#E4002B]" : "text-[#5B6475]"
                      }`}
                    >
                      {m.title}
                    </h4>
                    <span className="text-[10px] text-[#5B6475] shrink-0 font-medium">
                      {m.dayLabel}
                    </span>
                  </div>

                  <p className="text-xs text-[#5B6475] leading-relaxed">
                    {m.desc}
                  </p>

                  {/* Simulated WhatsApp Notification Bubble */}
                  {m.isDone && (
                    <div className="mt-2.5 p-3 rounded-xl bg-[#DCF8C6]/60 border border-[#25D366]/30 text-xs text-[#0F1A2E] space-y-1 shadow-2xs animate-in fade-in slide-in-from-top-1">
                      <div className="flex items-center justify-between text-[10px] font-semibold text-[#075E54]">
                        <span className="flex items-center gap-1">
                          <MessageSquare className="w-3 h-3 text-[#25D366]" />
                          {t("step5_tracker.whatsappUpdateBubble")}
                        </span>
                        <span className="text-[#5B6475] font-normal">{t("step5_tracker.justNow")}</span>
                      </div>
                      <p className="text-[11px] text-[#0F1A2E] leading-relaxed italic">
                        &ldquo;{m.whatsappMsg}&rdquo;
                      </p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Human Handoff: One-Tap 2-Hour Callback Button */}
      <div className="bg-white rounded-2xl border border-[#E3E6EC] p-4 sm:p-5 shadow-sm text-center space-y-3">
        <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#0F1A2E]">
          <PhoneCall className="w-4 h-4 text-[#E4002B]" />
          <span>{t("step5_tracker.needSpeak")}</span>
        </div>

        {callbackConfirmed ? (
          <div className="p-3 rounded-xl bg-[#F0FDF4] border border-[#12805C]/20 text-xs text-[#12805C] font-semibold flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            {t("step5_tracker.callbackRequested")}
          </div>
        ) : (
          <Button
            id="btn-one-tap-callback"
            variant="outline"
            size="md"
            loading={isCallingHandoff}
            onClick={handleOneTapCallback}
            className="w-full text-xs font-semibold text-[#0F1A2E] border-[#E3E6EC] hover:bg-[#F4F5F8]"
          >
            <PhoneCall className="w-3.5 h-3.5 mr-1.5 text-[#E4002B]" />
            {t("step5_tracker.callbackBtn")}
          </Button>
        )}

        <div className="pt-2 border-t border-[#E3E6EC] flex items-center justify-between text-[11px] text-[#5B6475]">
          <span>{t("step5_tracker.dedicatedCallback")}</span>
          <span className="flex items-center gap-1.5 font-semibold text-[#0F1A2E]">
            {t("step5_tracker.hourTarget", { hours: 2 })}
            <Pill variant="simulated">{t("common.simulatedTag")}</Pill>
          </span>
        </div>
      </div>

      {/* Once an order exists there is no way back to KYC: start a new order instead. */}
      <button
        type="button"
        data-testid="start-new-order"
        onClick={onStartNewOrder}
        className="w-full py-2.5 text-xs font-semibold text-[#5B6475] hover:text-[#0F1A2E] text-center transition-colors min-h-[44px] flex items-center justify-center"
      >
        {t("journeyNav.startNewOrder")}
      </button>
    </div>
  );
}