"use client";

import React from "react";
import Link from "next/link";
import { TrendingDown, AlertTriangle, ShieldCheck, ArrowRight, Zap, Building, HelpCircle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { useLocale } from "@/context/LocaleContext";
import aggregatesData from "@/data/aggregates.json";

/** The problem, from the 5,000-lead file (offline aggregates). Every figure here is from aggregates.json. */
export function CaseEvidence() {
  const { t } = useLocale();
  const { segmentTable, channelPerformance, gates } = aggregatesData;

  return (
    <section aria-labelledby="case-title" className="space-y-8">
      <div className="space-y-1">
        <h2 id="case-title" className="text-lg font-bold text-[var(--color-ink)]">{t("impact.caseTitle")}</h2>
        <p className="text-xs text-[var(--color-muted)]">{t("impact.caseSource")}</p>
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
              Are ones a digital self-serve journey is designed to avoid (our classification of the
              recorded drop reasons): physical sales visits, slow or unclear quotes and paperwork.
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
              The 1,485 dropped leads this journey is designed to address. None are recovered yet.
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
                <strong>Sathi Remedy:</strong> A self-serve advisor in Hindi, Punjabi and English on the web (the WhatsApp channel is simulated).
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
                no GSTIN. Document reading with human review; the DigiLocker step is simulated.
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
                <strong>Sathi Remedy:</strong> A Smart KYC step with document reading, rule checks and a simulated e-Sign.
              </span>
            </div>
          </Card>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* 4. SEGMENT ECONOMICS & PAYBACK TABLE */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[var(--color-ink)]">
            Segment Economics & Payback Months
          </h2>
          <p className="text-xs text-[var(--color-muted)]">
            Today, by segment. Micro retail and services has the most leads and the longest payback.
          </p>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Segment economics table">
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
                const isMicro = seg.segment === "Micro retail & services";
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
                      <span className={seg.conversionRatePercent < 5 ? "text-rose-800 font-bold" : "text-[var(--color-ink)]"}>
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
            Micro retail and services costs ₹20,007 to acquire today against an average monthly bundle
            of ₹2,505, a payback of 8 months: the longest of the four segments.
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
              Conversion with and without a GSTIN, by segment
            </h2>
            <Pill variant="valid">4.67x gap overall</Pill>
          </div>
          <p className="text-xs text-[var(--color-muted)]">
            A correlation in today&apos;s data, not proof of cause. In small multi-site businesses the gap runs the other way (10.9% with, 15.4% without).
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] space-y-2">
            <p className="text-xs font-semibold text-[var(--color-muted)]">
              Micro retail & services (2,709 total leads)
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
              1,278 of 2,709 leads (47.2%) have no GSTIN.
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
              1,074 of 1,247 leads have a GSTIN.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--color-brand-tint)] border border-[#F8B4C0] text-xs text-[var(--color-ink)] space-y-1">
          <p className="font-bold text-[#9B001D]">The Accel Sathi Architectural Solution:</p>
          <p className="text-[var(--color-ink)] leading-relaxed">
            Step 1 makes GSTIN strictly optional: <strong>15 of 25 catalogue products</strong> require no GSTIN.
            A business without a GSTIN can still get a price and order those products.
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
              Channel performance today
            </h2>
            <p className="text-xs text-[var(--color-muted)]">
              Referral converts best (14.8%). WhatsApp campaigns cost least per customer (₹4,026) but convert least (2.8%).
            </p>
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
      {/* 8. THE 3 STRATEGIC GATES WITH STOP RULES */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[var(--color-ink)]">
            Three gates with stop rules (targets)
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
    </section>
  );
}
