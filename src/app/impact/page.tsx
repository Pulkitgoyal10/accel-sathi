"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  TrendingDown,
  AlertTriangle,
  ShieldCheck,
  ArrowRight,
  Zap,
  Building,
  HelpCircle,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import aggregatesData from "@/data/aggregates.json";

export default function ImpactPage() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    document.title = "Impact & Drop-Off Analytics · Accel Sathi";
    setMounted(true);
  }, []);

  const {
    funnel,
    segmentTable,
    channelPerformance,
    scenarioTable,
    gates,
  } = aggregatesData;

  // Funnel comparison data for Recharts: Today vs Base Target
  const funnelChartData = [
    {
      stage: "1. Leads",
      short: "Leads",
      today: funnel.counts.leads,
      target: 5000,
      todayRate: "100%",
      targetRate: "100%",
    },
    {
      stage: "2. Contacted",
      short: "Contact",
      today: funnel.counts.contacted,
      target: 3450,
      todayRate: `${funnel.stepRates.leadToContact}%`,
      targetRate: "69.0%",
    },
    {
      stage: "3. Needs Assessed",
      short: "Needs",
      today: funnel.counts.needsAssessed,
      target: 2105,
      todayRate: `${funnel.stepRates.contactToNeeds}%`,
      targetRate: "61.0%",
    },
    {
      stage: "4. Quote Accepted",
      short: "Quote",
      today: funnel.counts.quoteAccepted,
      target: 968,
      todayRate: `${funnel.stepRates.needsToQuote}%`,
      targetRate: "46.0%",
    },
    {
      stage: "5. KYC Complete",
      short: "KYC",
      today: funnel.counts.kycComplete,
      target: 716,
      todayRate: `${funnel.stepRates.quoteToKyc}%`,
      targetRate: "74.0%",
    },
    {
      stage: "6. Activated",
      short: "Active",
      today: funnel.counts.activated,
      target: 473,
      todayRate: `${funnel.stepRates.kycToActive}%`,
      targetRate: "66.0%",
    },
  ];

  // Channel comparison data
  const channelChartData = channelPerformance.map((ch) => ({
    name: ch.channel.replace(" Direct", "").replace(" Inbound", ""),
    cac: ch.cacInr,
    conversion: ch.conversionRatePercent,
  }));

  return (
    <div className="container py-8 max-w-5xl space-y-10">
      {/* Page Header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full bg-[var(--color-brand-tint)] px-3 py-1 text-xs font-semibold text-[#9B001D]">
            Airtel SYNC · Track A: Project Udyam Digital
          </span>
          <Pill variant="valid">Audited Synthetic Data</Pill>
        </div>
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-[var(--color-ink)] tracking-tight">
          SMB Telecom Transformation Proof
        </h1>
        <p className="text-sm sm:text-base text-[var(--color-muted)] max-w-3xl leading-relaxed">
          Aggregated evidence from 5,000 SMB lead journeys across 6 business segments.
          Revealing why 92.6% of leads drop today and how an instant, GSTIN-optional
          digital journey directly recovers 1,485 dropped customers.
        </p>
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 1. HERO METRIC: THE 32.1% AVOIDABLE LEAK */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <div className="bg-gradient-to-br from-[#0F1A2E] to-[#1E293B] text-white rounded-2xl p-6 sm:p-8 shadow-md relative overflow-hidden">
        <div className="relative z-10 space-y-4">
          <div className="flex items-center gap-2 text-rose-400 font-semibold text-xs tracking-wider uppercase">
            <AlertTriangle className="w-4 h-4" />
            <span>Core Business Case Insight</span>
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-white leading-tight">
              1,485 of 4,632 dropped leads (32.1%)
            </h2>
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl">
              Are directly avoidable in a digital self-serve journey. They fail not
              because of price or competition, but because of physical sales visits,
              opaque paper quotes, and rigid GSTIN demands.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-700/60">
            <div>
              <p className="text-xs text-slate-400">Total Leads Analyzed</p>
              <p className="text-xl font-bold text-white">5,000</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Current Conversion Rate</p>
              <p className="text-xl font-bold text-rose-400">7.36% (368 active)</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Acquisition Budget Spent</p>
              <p className="text-xl font-bold text-emerald-400">₹55.4 Lakhs (₹15,053 CAC)</p>
            </div>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 2. THE 4 AVOIDABLE LEAK GROUPS */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[var(--color-ink)]">
              The 4 Avoidable Leak Groups
            </h2>
            <p className="text-xs sm:text-sm text-[var(--color-muted)]">
              Detailed breakdown of the 1,485 dropped leads recovered by Accel Sathi
            </p>
          </div>
          <Pill variant="simulated">32.1% of All Drops</Pill>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Leak 1: Physical Visits */}
          <Card className="p-5 border-l-4 border-l-[var(--color-brand)] space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-semibold text-[var(--color-brand)] uppercase tracking-wide">
                  Bottleneck 1 · Physical Visits
                </span>
                <h3 className="text-xl font-bold text-[var(--color-ink)] mt-0.5">
                  827 Leads Dropped
                </h3>
              </div>
              <span className="p-2 rounded-xl bg-[var(--color-brand-tint)] text-[var(--color-brand)]">
                <TrendingDown className="w-5 h-5" />
              </span>
            </div>
            <div className="space-y-1.5 text-xs text-[var(--color-muted)]">
              <div className="flex justify-between py-1 border-b border-[var(--color-border)]">
                <span>Owner had no time for a sales rep visit:</span>
                <strong className="text-[var(--color-ink)]">531 leads</strong>
              </div>
              <div className="flex justify-between py-1">
                <span>Visit not scheduled by sales rep:</span>
                <strong className="text-[var(--color-ink)]">296 leads</strong>
              </div>
            </div>
            <div className="p-3 bg-[var(--color-background)] rounded-xl text-xs text-[var(--color-ink)] flex items-start gap-2">
              <Zap className="w-4 h-4 text-[var(--color-brand)] shrink-0 mt-0.5" />
              <span>
                <strong>Sathi Remedy:</strong> Replaced by instant self-serve AI Advisor
                in Hindi, Punjabi & English available 24/7 on WhatsApp & Web.
              </span>
            </div>
          </Card>

          {/* Leak 2: Slow/Complex Quotes */}
          <Card className="p-5 border-l-4 border-l-[var(--color-warning)] space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-semibold text-[var(--color-warning)] uppercase tracking-wide">
                  Bottleneck 2 · Quoting Friction
                </span>
                <h3 className="text-xl font-bold text-[var(--color-ink)] mt-0.5">
                  385 Leads Dropped
                </h3>
              </div>
              <span className="p-2 rounded-xl bg-amber-50 text-[var(--color-warning)]">
                <HelpCircle className="w-5 h-5" />
              </span>
            </div>
            <div className="space-y-1.5 text-xs text-[var(--color-muted)]">
              <div className="flex justify-between py-1 border-b border-[var(--color-border)]">
                <span>Quote too complex to understand:</span>
                <strong className="text-[var(--color-ink)]">206 leads</strong>
              </div>
              <div className="flex justify-between py-1">
                <span>Quote took too long to arrive:</span>
                <strong className="text-[var(--color-ink)]">179 leads</strong>
              </div>
            </div>
            <div className="p-3 bg-[var(--color-background)] rounded-xl text-xs text-[var(--color-ink)] flex items-start gap-2">
              <Zap className="w-4 h-4 text-[var(--color-warning)] shrink-0 mt-0.5" />
              <span>
                <strong>Sathi Remedy:</strong> Instant bundle calculator with one
                transparent all-in price, zero hidden fees, and pure-logic rule audit trails.
              </span>
            </div>
          </Card>

          {/* Leak 3: Missing GST/Udyam Documents */}
          <Card className="p-5 border-l-4 border-l-blue-600 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-semibold text-blue-600 uppercase tracking-wide">
                  Bottleneck 3 · Missing Business Proofs
                </span>
                <h3 className="text-xl font-bold text-[var(--color-ink)] mt-0.5">
                  141 Leads Dropped
                </h3>
              </div>
              <span className="p-2 rounded-xl bg-blue-50 text-blue-600">
                <Building className="w-5 h-5" />
              </span>
            </div>
            <div className="space-y-1.5 text-xs text-[var(--color-muted)]">
              <div className="flex justify-between py-1 border-b border-[var(--color-border)]">
                <span>Missing GST or Udyam certificate:</span>
                <strong className="text-[var(--color-ink)]">94 leads</strong>
              </div>
              <div className="flex justify-between py-1">
                <span>Document details did not match:</span>
                <strong className="text-[var(--color-ink)]">47 leads</strong>
              </div>
            </div>
            <div className="p-3 bg-[var(--color-background)] rounded-xl text-xs text-[var(--color-ink)] flex items-start gap-2">
              <Zap className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <span>
                <strong>Sathi Remedy:</strong> GSTIN-optional onboarding: 15 products need
                no GSTIN. Tolerant OCR and DigiLocker fast-track accept alternative proofs.
              </span>
            </div>
          </Card>

          {/* Leak 4: Paperwork & Signatory Delay */}
          <Card className="p-5 border-l-4 border-l-emerald-600 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wide">
                  Bottleneck 4 · KYC & Signatory Delay
                </span>
                <h3 className="text-xl font-bold text-[var(--color-ink)] mt-0.5">
                  132 Leads Dropped
                </h3>
              </div>
              <span className="p-2 rounded-xl bg-emerald-50 text-emerald-800">
                <ShieldCheck className="w-5 h-5" />
              </span>
            </div>
            <div className="space-y-1.5 text-xs text-[var(--color-muted)]">
              <div className="flex justify-between py-1 border-b border-[var(--color-border)]">
                <span>Found paperwork process too long:</span>
                <strong className="text-[var(--color-ink)]">79 leads</strong>
              </div>
              <div className="flex justify-between py-1">
                <span>Authorised signatory not available:</span>
                <strong className="text-[var(--color-ink)]">53 leads</strong>
              </div>
            </div>
            <div className="p-3 bg-[var(--color-background)] rounded-xl text-xs text-[var(--color-ink)] flex items-start gap-2">
              <Zap className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
              <span>
                <strong>Sathi Remedy:</strong> 10-minute Smart KYC workbench with instant
                OCR extraction and simulated mobile Aadhaar e-Sign.
              </span>
            </div>
          </Card>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 3. FUNNEL CHART: TODAY VS BASE TARGET */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[var(--color-ink)]">
              Full Funnel Progression: Today vs Base Target
            </h2>
            <p className="text-xs text-[var(--color-muted)]">
              Volume of businesses advancing through each stage per 5,000 initial leads
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#E4002B]" />
              <span className="text-[var(--color-muted)]">Today (368 active)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#0F1A2E]" />
              <span className="text-[var(--color-muted)]">Base Target (473 active)</span>
            </div>
          </div>
        </div>

        {/* Scrollable container on mobile */}
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Funnel Stage Conversion Chart">
          <div className="min-w-[540px] h-72">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={funnelChartData}
                  margin={{ top: 20, right: 20, left: 0, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E3E6EC" />
                  <XAxis dataKey="short" tick={{ fontSize: 12, fill: "#5B6475" }} />
                  <YAxis tick={{ fontSize: 12, fill: "#5B6475" }} />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div className="bg-white p-3 rounded-xl border border-[#E3E6EC] shadow-md text-xs space-y-1">
                          <p className="font-bold text-[#0F1A2E]">{d.stage}</p>
                          <p className="text-[#E4002B]">
                            Today: <strong>{d.today.toLocaleString("en-IN")}</strong> ({d.todayRate})
                          </p>
                          <p className="text-[#0F1A2E]">
                            Base Target: <strong>{d.target.toLocaleString("en-IN")}</strong> ({d.targetRate})
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Legend />
                  <Bar dataKey="today" name="Today (Actual)" fill="#E4002B" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="target" name="Base Target" fill="#0F1A2E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[var(--color-muted)]">
                Loading funnel chart…
              </div>
            )}
          </div>
        </div>

        <p className="text-[11px] text-[var(--color-muted)] text-center pt-2 border-t border-[var(--color-border)]">
          Base scenario delivers <strong>+105 additional active customers (+28.5% lift)</strong> on the exact same ₹55.4 Lakh marketing budget.
        </p>
      </Card>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 4. SEGMENT ECONOMICS & PAYBACK TABLE */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[var(--color-ink)]">
            Segment Economics & Payback Months
          </h2>
          <p className="text-xs text-[var(--color-muted)]">
            Micro-retail represents 54% of leads but suffers 20.0-month payback under manual sales visits
          </p>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Funnel Stage Conversion Chart">
          <table className="w-full text-left text-xs min-w-[620px]">
            <thead>
              <tr className="border-b border-[var(--color-border)] text-[var(--color-muted)] font-semibold">
                <th className="py-2.5 px-3">Segment</th>
                <th className="py-2.5 px-3 text-right">Leads Share</th>
                <th className="py-2.5 px-3 text-right">Lead-to-Active</th>
                <th className="py-2.5 px-3 text-right">CAC (INR)</th>
                <th className="py-2.5 px-3 text-right">Avg Monthly Bundle</th>
                <th className="py-2.5 px-3 text-right">Payback Period</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {segmentTable.map((seg) => {
                const isMicro = seg.segment === "Micro Retail";
                return (
                  <tr
                    key={seg.segment}
                    className={isMicro ? "bg-rose-50/60 font-medium" : "hover:bg-[var(--color-background)]"}
                  >
                    <td className="py-3 px-3 flex items-center gap-2">
                      <span className="font-semibold text-[var(--color-ink)]">
                        {seg.segment}
                      </span>
                      {isMicro && <Pill variant="incomplete">High Priority</Pill>}
                    </td>
                    <td className="py-3 px-3 text-right text-[var(--color-ink)]">
                      {seg.shareOfLeadsPercent}% ({seg.leads.toLocaleString("en-IN")})
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className={seg.conversionRatePercent < 5 ? "text-rose-600 font-bold" : "text-[var(--color-ink)]"}>
                        {seg.conversionRatePercent}%
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-[var(--color-ink)]">
                      ₹{seg.cacInr.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-3 text-right text-[var(--color-ink)]">
                      ₹{seg.avgMonthlyBundleInr.toLocaleString("en-IN")}/mo
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className={`px-2 py-0.5 rounded-md font-bold ${
                        seg.paybackMonths > 12
                          ? "bg-rose-100 text-rose-700"
                          : seg.paybackMonths > 6
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}>
                        {seg.paybackMonths} mo
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="bg-[var(--color-background)] p-3.5 rounded-xl border border-[var(--color-border)] text-xs text-[var(--color-ink)] space-y-1">
          <p className="font-semibold text-[var(--color-brand)]">Why Payback Matters:</p>
          <p className="text-[var(--color-muted)] leading-relaxed">
            Sending a physical sales executive to a kirana shop selling a ₹999/month bundle costs
            ₹20,007 in blended acquisition cost (20-month payback). By moving to a 10-minute digital journey
            with WhatsApp onboarding and instant UPI autopay, CAC drops to under ₹6,000, reducing payback
            from <strong>20.0 months to 6.0 months</strong>.
          </p>
        </div>
      </Card>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 5. GSTIN-WITHIN-SEGMENT PROOF */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-[var(--color-ink)]">
              GSTIN-Within-Segment Proof: The Missing Half
            </h2>
            <Pill variant="valid">4.66x Lift</Pill>
          </div>
          <p className="text-xs text-[var(--color-muted)]">
            Small merchants without GSTIN convert at just 1.6% today because telcos mandate a GSTIN upfront.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] space-y-2">
            <p className="text-xs font-semibold text-[var(--color-muted)]">
              Micro Retail (2,709 total leads)
            </p>
            <div className="flex items-baseline justify-between">
              <div>
                <span className="text-2xl font-black text-emerald-800">6.3%</span>
                <p className="text-[11px] text-[var(--color-muted)]">With GSTIN (90 / 1,431 active)</p>
              </div>
              <span className="text-sm font-bold text-[var(--color-muted)]">vs</span>
              <div className="text-right">
                <span className="text-2xl font-black text-rose-600">1.6%</span>
                <p className="text-[11px] text-[var(--color-muted)]">Without GSTIN (20 / 1,278 active)</p>
              </div>
            </div>
            <p className="text-[11px] text-[var(--color-muted)] pt-1 border-t border-[var(--color-border)]">
              Nearly half (47.2%) of micro-retail leads have no GSTIN and are rejected at Step 1 today.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] space-y-2">
            <p className="text-xs font-semibold text-[var(--color-muted)]">
              Professional Offices (1,247 total leads)
            </p>
            <div className="flex items-baseline justify-between">
              <div>
                <span className="text-2xl font-black text-emerald-800">12.1%</span>
                <p className="text-[11px] text-[var(--color-muted)]">With GSTIN (130 / 1,074 active)</p>
              </div>
              <span className="text-sm font-bold text-[var(--color-muted)]">vs</span>
              <div className="text-right">
                <span className="text-2xl font-black text-rose-600">4.6%</span>
                <p className="text-[11px] text-[var(--color-muted)]">Without GSTIN (8 / 173 active)</p>
              </div>
            </div>
            <p className="text-[11px] text-[var(--color-muted)] pt-1 border-t border-[var(--color-border)]">
              Consultants and independent professionals convert 2.6x higher when GSTIN friction is eliminated.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--color-brand-tint)] border border-[#F8B4C0] text-xs text-[var(--color-ink)] space-y-1">
          <p className="font-bold text-[#9B001D]">The Accel Sathi Architectural Solution:</p>
          <p className="text-[var(--color-ink)] leading-relaxed">
            Step 1 makes GSTIN strictly optional: <strong>15 of 25 catalogue products</strong> require no GSTIN.
            Merchants can verify identity using Udyam registration, electricity bill, or shop licence,
            unlocking thousands of previously discarded micro-businesses.
          </p>
        </div>
      </Card>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 6. CHANNEL COMPARISON */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[var(--color-ink)]">
              Channel Efficiency: WhatsApp & Digital vs Field Sales
            </h2>
            <p className="text-xs text-[var(--color-muted)]">
              Digital inbound channels convert 3x higher at one-third the customer acquisition cost
            </p>
          </div>
          <Pill variant="valid">Zero Paperwork</Pill>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Funnel Stage Conversion Chart">
          <div className="min-w-[500px] h-64">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={channelChartData} margin={{ top: 20, right: 20, left: 10, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E3E6EC" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#5B6475" }} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11, fill: "#5B6475" }} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: "#5B6475" }} />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div className="bg-white p-3 rounded-xl border border-[#E3E6EC] shadow-md text-xs space-y-1">
                          <p className="font-bold text-[#0F1A2E]">{d.name}</p>
                          <p className="text-[#E4002B]">
                            CAC: <strong>₹{d.cac.toLocaleString("en-IN")}</strong>
                          </p>
                          <p className="text-[#0F1A2E]">
                            Conversion Rate: <strong>{d.conversion}%</strong>
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Legend />
                  <Bar yAxisId="left" dataKey="cac" name="CAC (INR)" fill="#E4002B" radius={[4, 4, 0, 0]} />
                  <Bar yAxisId="right" dataKey="conversion" name="Conversion %" fill="#0F1A2E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : null}
          </div>
        </div>

        <div className="overflow-x-auto pt-2" tabIndex={0} role="region" aria-label="Channel Performance and Acquisition Cost Table">
          <table className="w-full text-left text-xs min-w-[500px]">
            <thead>
              <tr className="border-b border-[var(--color-border)] text-[var(--color-muted)] font-semibold">
                <th className="py-2 px-3">Lead Source</th>
                <th className="py-2 px-3 text-right">Leads</th>
                <th className="py-2 px-3 text-right">Activated</th>
                <th className="py-2 px-3 text-right">Conversion %</th>
                <th className="py-2 px-3 text-right">CAC (INR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {channelPerformance.map((ch) => (
                <tr key={ch.channel} className="hover:bg-[var(--color-background)]">
                  <td className="py-2 px-3 font-medium text-[var(--color-ink)]">{ch.channel}</td>
                  <td className="py-2 px-3 text-right text-[var(--color-muted)]">{ch.leads.toLocaleString("en-IN")}</td>
                  <td className="py-2 px-3 text-right font-semibold text-[var(--color-ink)]">{ch.activated}</td>
                  <td className="py-2 px-3 text-right font-bold text-emerald-800">{ch.conversionRatePercent}%</td>
                  <td className="py-2 px-3 text-right text-[var(--color-ink)]">₹{ch.cacInr.toLocaleString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 7. SCENARIO MATRIX: TARGETS VS DECK */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-[var(--color-ink)]">
              Scenario Target Matrix (Constant ₹55.4 Lakh Budget)
            </h2>
            <Pill variant="incomplete">Strategic Targets</Pill>
          </div>
          <p className="text-xs text-[var(--color-muted)]">
            Marked as targets, not measurements. Calculated using the 5-stage conversion rates from the strategy deck.
          </p>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Funnel Stage Conversion Chart">
          <table className="w-full text-left text-xs min-w-[620px]">
            <thead>
              <tr className="border-b border-[var(--color-border)] text-[var(--color-muted)] font-semibold">
                <th className="py-2.5 px-3">Scenario</th>
                <th className="py-2.5 px-3">Stage Rates (C | N | Q | K | A)</th>
                <th className="py-2.5 px-3 text-right">Computed Customers</th>
                <th className="py-2.5 px-3 text-right">Deck Target Customers</th>
                <th className="py-2.5 px-3 text-right">Computed CAC</th>
                <th className="py-2.5 px-3 text-right">Deck Target CAC</th>
                <th className="py-2.5 px-3 text-right">Rounding Variance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {scenarioTable.map((sc) => {
                return (
                  <tr
                    key={sc.name}
                    className={sc.name === "Base" ? "bg-emerald-50/70 font-medium" : "hover:bg-[var(--color-background)]"}
                  >
                    <td className="py-3 px-3">
                      <span className="font-bold text-[var(--color-ink)]">{sc.label}</span>
                      {sc.name === "Base" && <Pill variant="valid" className="ml-2">Recommended</Pill>}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-[var(--color-muted)]">
                      {sc.ratesString}
                    </td>
                    <td className="py-3 px-3 text-right font-black text-[var(--color-ink)]">
                      {sc.computedCustomers}
                    </td>
                    <td className="py-3 px-3 text-right text-[var(--color-muted)]">
                      {sc.deckCustomers}
                    </td>
                    <td className="py-3 px-3 text-right font-black text-[var(--color-brand)]">
                      ₹{sc.computedCacInr.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-3 text-right text-[var(--color-muted)]">
                      ₹{sc.deckCacInr.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-3 text-right text-[11px]">
                      {sc.cacDifferenceInr === 0 ? (
                        <span className="text-[var(--color-muted)]">Exact match</span>
                      ) : (
                        <span className={sc.cacDifferenceInr > 0 ? "text-amber-700" : "text-emerald-700"}>
                          {sc.cacDifferenceInr > 0 ? `+₹${sc.cacDifferenceInr}` : `-₹${Math.abs(sc.cacDifferenceInr)}`} CAC
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="text-[11px] text-[var(--color-muted)] leading-relaxed pt-1 border-t border-[var(--color-border)]">
          <strong>Note on rounding variances:</strong> The minor differences (+₹7 on Conservative, +₹17 on Base,
          and -₹5 on Stretch) stem directly from the strategy deck rounding stage rates to the nearest integer
          percentages (e.g. 69% vs exact decimals). Accel Sathi reports both computed and deck values transparently.
        </p>
      </Card>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 8. THE 3 STRATEGIC GATES WITH STOP RULES */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[var(--color-ink)]">
            Three Strategic Execution Gates & Stop Rules
          </h2>
          <p className="text-xs text-[var(--color-muted)]">
            Strict threshold gates to prevent capital waste and ensure unit economics hold before scaling
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {gates.map((g) => (
            <Card key={g.gateId} className="p-5 space-y-3 border-t-4 border-t-[var(--color-brand)] flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--color-brand)] uppercase tracking-wide">
                    {g.timing}
                  </span>
                  <Pill variant="incomplete">{g.stage}</Pill>
                </div>
                <h3 className="text-base font-bold text-[var(--color-ink)]">
                  {g.name}
                </h3>
                <div className="p-2.5 bg-[var(--color-background)] rounded-xl space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--color-muted)]">Target:</span>
                    <strong className="text-emerald-800 font-bold">{g.targetMetric}</strong>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[var(--color-muted)]">Baseline:</span>
                    <span className="text-[var(--color-muted)]">{g.baselineMetric}</span>
                  </div>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-900 space-y-1">
                <p className="font-bold flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                  Stop Rule ({g.stopThreshold}):
                </p>
                <p className="leading-snug">{g.stopRule}</p>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Bottom CTA Banner */}
      <Card className="p-6 text-center space-y-4 bg-gradient-to-b from-white to-[var(--color-background)]">
        <h3 className="text-lg font-bold text-[var(--color-ink)]">
          Experience the End-to-End Prototype
        </h3>
        <p className="text-xs text-[var(--color-muted)] max-w-lg mx-auto">
          Test the journey on mobile web or WhatsApp skin, inspect the agent console,
          or read our DPDP Act 2023 trust architecture.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild size="md">
            <Link href="/journey">
              Start 5-Step Journey <ArrowRight className="w-4 h-4 ml-1" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="md">
            <Link href="/whatsapp">Open WhatsApp Skin</Link>
          </Button>
          <Button asChild variant="outline" size="md">
            <Link href="/console">Agent Console</Link>
          </Button>
          <Button asChild variant="outline" size="md">
            <Link href="/trust">Privacy & DPDP</Link>
          </Button>
        </div>
      </Card>
    </div>
  );
}
