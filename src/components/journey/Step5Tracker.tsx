"use client";

import React, { useState, useEffect, useTransition } from "react";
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
import { getOrderAttemptKey, clearOrderAttemptKey } from "@/lib/orderKey";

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
  onHandoffClick: () => void;
}

interface OrderResponseData {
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
          }
        } catch {}
      }
    }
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
      setOrderError("This price has expired. Please go back to your quote (Step 3) to refresh it.");
      setIsPlacingOrder(false);
      return;
    }

    try {
      const res = await fetch("/api/order", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": getOrderAttemptKey() },
        // Tokens and enums only: never a price, product list or identifier mask.
        body: JSON.stringify({
          consentToken,
          quoteToken,
          yearly: payYearly,
          segment: segment || undefined,
        })
      });

      const data = await res.json();
      if (res.ok && data.ok) {
        clearOrderAttemptKey();
        const orderSummary: OrderResponseData = {
          orderId: data.orderId,
          orderToken: data.orderToken,
          tracker: data.tracker,
          // Server-recomputed figures from the signed order, not the client's copy.
          monthlyTotalInr: data.monthlyTotalInr,
          setupFeeInr: data.setupFeeInr,
          contractMonths: data.contractMonths
        };

        setOrderData(orderSummary);
        if (typeof window !== "undefined") {
          sessionStorage.setItem("accel_sathi_order", JSON.stringify(orderSummary));
        }
      } else {
        setOrderError(data.message || "Failed to place order. Please review consent and retry.");
      }
    } catch {
      setOrderError("Network error while registering order. Please check connection.");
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
            <Pill variant="simulated" label="Simulated" />
          </div>

          {/* Amount Breakdown Card */}
          <div className="my-4 p-4 rounded-xl bg-[#F4F5F8] border border-[#E3E6EC] space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#5B6475]">
                {t("upi_mandate.monthlyAmount")}
              </span>
              <strong className="text-base font-bold text-[#0F1A2E]">
                ₹{bundle.monthlyTotalInr.toLocaleString("en-IN")}/mo
              </strong>
            </div>

            <div className="flex items-center justify-between text-xs text-[#5B6475] pt-2 border-t border-[#E3E6EC]">
              <span>{t("upi_mandate.setupAmount")}</span>
              <span className="font-semibold text-[#12805C]">
                {bundle.oneTimeSetupInr === 0 ? "₹0 (Waived)" : `₹${bundle.oneTimeSetupInr}`}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs text-[#5B6475]">
              <span>Contract Period</span>
              <span className="font-semibold text-[#0F1A2E]">
                {bundle.maxContractMonths} Months
              </span>
            </div>
          </div>

          {/* Simulated Payment Inputs (No Real Credential Storage) */}
          <div className="space-y-3 my-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F1A2E] mb-1">
                Virtual Payment Address (UPI ID) · <span className="font-normal text-[#5B6475]">Simulated</span>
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
                Issuing Bank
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
              <strong className="font-semibold text-[#12805C]">No Bill Shock Guarantee. </strong>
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
              I authorize Accel Business to register a monthly recurring mandate of <strong>₹{bundle.monthlyTotalInr.toLocaleString("en-IN")}</strong> starting only after verified activation.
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
                  Registering Order & Token...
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
          <Pill variant="simulated" label="Simulated Tracker" />
        </div>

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
                Active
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
                <span className="text-[#12805C] font-semibold">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#5B6475]" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>

        {/* Masked Order Summary */}
        <div className="p-3.5 rounded-xl border border-[#E3E6EC] bg-white space-y-2.5 text-xs text-[#0F1A2E] mb-4">
          <div className="flex items-center justify-between font-semibold">
            <span className="flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#E4002B]" />
              {tradeName || "Your Enterprise"}
            </span>
            <span className="text-[#5B6475]">
              {maskedGstin ? `GSTIN: ${maskedGstin}` : "GST-Free Product"}
            </span>
          </div>

          <div className="pt-2 border-t border-[#E3E6EC] flex items-center justify-between text-xs">
            <span className="flex items-center gap-1 text-[#5B6475]">
              <Package className="w-3.5 h-3.5 text-[#5B6475]" />
              {bundle.items.length} Product{bundle.items.length > 1 ? "s" : ""} · {bundle.maxContractMonths}m Term
            </span>
            <span className="font-bold text-sm text-[#0F1A2E]">
              ₹{orderData.monthlyTotalInr.toLocaleString("en-IN")}/mo
            </span>
          </div>
        </div>

        {/* Demo Speed Controller */}
        <div className="p-3 rounded-xl bg-[#FDECEF] border border-[#E4002B]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#E4002B] shrink-0" />
            <div>
              <p className="text-xs font-bold text-[#0F1A2E]">
                {isDemoSpeed ? t("step5_tracker.demoSpeedActive") : "Accelerated Simulation"}
              </p>
              <p className="text-[11px] text-[#5B6475]">
                Compresses 5 to 8 calendar days into seconds for live demo.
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
            Installation Milestones
          </h3>
          <span className="text-xs font-semibold text-[#12805C]">
            Target: {orderData.tracker.rangeLabel}
          </span>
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
                        <span className="text-[#5B6475] font-normal">Just now</span>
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
          <span>Need to speak with our enterprise team?</span>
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
          <span>Dedicated Advisor Callback</span>
          <span className="flex items-center gap-1.5 font-semibold text-[#0F1A2E]">
            2-hour target
            <Pill variant="simulated">{t("common.simulatedTag")}</Pill>
          </span>
        </div>
      </div>

      {/* Back to KYC button */}
      <button
        onClick={onBackToKyc}
        className="w-full py-2.5 text-xs font-semibold text-[#5B6475] hover:text-[#0F1A2E] text-center transition-colors min-h-[44px] flex items-center justify-center"
      >
        ← {t("step5_tracker.btnBackKyc")}
      </button>
    </div>
  );
}