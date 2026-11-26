"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { StickyCTA } from "@/components/ui/StickyCTA";
import { useLocale } from "@/context/LocaleContext";
import {
  TrendingDown,
  Clock,
  FileText,
  ArrowRight,
  MessageSquare,
  BarChart3,
  Headphones,
  ShieldCheck,
  Zap,
} from "lucide-react";
import aggregatesData from "@/data/aggregates.json";
import { readSavedProgress } from "@/lib/journeyStorage";
import dynamic from "next/dynamic";

// Loaded after the page, so the landing page does not carry the account code in its first load.
const AccountResumeCard = dynamic(() => import("@/components/account/AccountResumeCard").then((m) => m.AccountResumeCard), { ssr: false });

export default function LandingPage() {
  const { t } = useLocale();
  // E1: a visitor with saved progress in this tab sees a "Continue your order" card.
  const [savedStep, setSavedStep] = useState<number | undefined>(undefined);
  // V3b: a signed-in visitor's account card replaces the this-tab card.
  const [accountCard, setAccountCard] = useState(false);

  useEffect(() => {
    document.title = "Accel Sathi — Business Telecom, One Sitting";
    setSavedStep(readSavedProgress());
  }, []);

  // Live values from src/data/aggregates.json (Zero row-level data)
  const { funnel, avoidableLeaks, metadata } = aggregatesData;

  const visitsLeak = avoidableLeaks.groups.find((g) => g.category === "visits")?.total ?? 827;
  const quotesLeak = avoidableLeaks.groups.find((g) => g.category === "quote")?.total ?? 385;
  const kycLeak = avoidableLeaks.groups.find((g) => g.category === "kyc_paperwork")?.total ?? 273;

  const LEAK_CARDS = [
    {
      icon: TrendingDown,
      labelKey: "landing.leak.visits" as const,
      value: visitsLeak,
      description: "Sales visits not scheduled or owner had no time (531 + 296)",
      color: "text-[var(--color-brand)]",
    },
    {
      icon: Clock,
      labelKey: "landing.leak.quotes" as const,
      value: quotesLeak,
      description: "Quote too complex or delayed beyond interest window (206 + 179)",
      color: "text-[var(--color-warning)]",
    },
    {
      icon: FileText,
      labelKey: "landing.leak.kyc" as const,
      value: kycLeak,
      description: "Missing GSTIN/Udyam, signatory absent, or long forms (94 + 79 + 53 + 47)",
      color: "text-[var(--color-danger)]",
    },
  ];

  return (
    <div className="has-sticky-cta">
      <AccountResumeCard onShown={setAccountCard} />
      {savedStep !== undefined && !accountCard && (
        <section className="container pt-6" aria-label={t("journeyNav.resumeTitle")}>
          <div
            data-testid="resume-card"
            className="mx-auto flex max-w-3xl items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-xs"
          >
            <div>
              <p className="text-sm font-bold text-[var(--color-ink)]">{t("journeyNav.resumeTitle")}</p>
              <p className="text-xs text-[var(--color-muted)]">{t("journeyNav.resumeStep", { step: savedStep })}</p>
            </div>
            <Link
              href={`/journey?step=${savedStep}`}
              className="inline-flex min-h-[44px] items-center rounded-[12px] bg-[var(--color-brand)] px-4 text-sm font-semibold text-white"
            >
              {t("journeyNav.resumeCta")}
            </Link>
          </div>
        </section>
      )}

      {/* Hero */}
      <section className="container pt-10 pb-8 md:pt-16 md:pb-12">
        <div className="max-w-3xl mx-auto text-center space-y-4">
          {/* Badge */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center rounded-full bg-[var(--color-brand-tint)] px-3 py-1 text-xs font-semibold text-[#9B001D]">
              Airtel SYNC | YTL Hackathon 2026 · Track A &ldquo;Project Udyam Digital&rdquo;
            </span>
            <Pill variant="valid">GSTIN-Optional</Pill>
          </div>

          {/* Headline */}
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-[var(--color-ink)] leading-tight tracking-tight">
            {t("landing.headline")}
          </h1>
          <p className="text-base sm:text-lg text-[var(--color-muted)] max-w-xl mx-auto leading-relaxed">
            {t("landing.sub")} One transparent price, instant Smart KYC, and live tracker.
          </p>

          {/* Dual CTAs: Journey + WhatsApp */}
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Button size="lg" asChild className="min-w-[200px]">
              <Link href="/journey">
                {t("landing.cta")} <ArrowRight className="w-4 h-4 ml-1.5" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild className="min-w-[180px]">
              <Link href="/whatsapp">
                <MessageSquare className="w-4 h-4 mr-1.5 text-emerald-600" />
                WhatsApp Skin
              </Link>
            </Button>
          </div>

          {/* GST-free quick browse */}
          <p className="pt-1">
            <Link
              href="/products?nogstin=1"
              className="inline-flex items-center min-h-[44px] px-2 text-sm font-semibold text-[#B30022] underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand)] rounded-lg"
            >
              {t("browse.landingLink")}
            </Link>
          </p>
        </div>
      </section>

      {/* Stats strip - live audited metrics */}
      <section className="border-y border-[var(--color-border)] bg-white py-6">
        <div className="container">
          <div className="grid grid-cols-3 gap-4 max-w-xl mx-auto text-center">
            <div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[var(--color-brand)]">
                {funnel.overallConversionRate}%
              </p>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">Lead-to-activate (368 / 5,000)</p>
            </div>
            <div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[var(--color-ink)]">
                {metadata.avgInstallationDays}
              </p>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">Avg days to line activation</p>
            </div>
            <div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[var(--color-ink)]">
                {metadata.avgChaseCalls}×
              </p>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">Status calls per customer</p>
            </div>
          </div>
        </div>
      </section>

      {/* Leak cards - live from aggregates.json */}
      <section className="container py-10 space-y-6">
        <div className="text-center max-w-xl mx-auto space-y-2">
          <h2 className="text-xl font-bold text-[var(--color-ink)]">
            {t("landing.leaks")}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--color-muted)]">
            <strong className="text-[#B30022]">{avoidableLeaks.totalAvoidable.toLocaleString("en-IN")} of {avoidableLeaks.totalDrops.toLocaleString("en-IN")} drops ({avoidableLeaks.avoidablePercent}%)</strong> are directly avoidable in a digital self-serve journey.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto">
          {LEAK_CARDS.map(({ icon: Icon, labelKey, value, description, color }) => (
            <Card key={labelKey} className="text-center p-5">
              <Icon className={`h-7 w-7 mx-auto mb-3 ${color}`} />
              <p className="text-3xl font-extrabold text-[var(--color-ink)]">
                {value.toLocaleString("en-IN")}
              </p>
              <p className="text-sm font-bold text-[var(--color-ink)] mt-1">{t(labelKey)}</p>
              <p className="text-xs text-[var(--color-muted)] mt-1.5 leading-snug">{description}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* PROMINENT PROTOTYPE NAVIGATION HUB */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <section className="container py-8 border-t border-[var(--color-border)]">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="text-center space-y-1">
            <h2 className="text-lg sm:text-xl font-bold text-[var(--color-ink)]">
              Explore the Accel Sathi Prototype
            </h2>
            <p className="text-xs text-[var(--color-muted)]">
              Every interface and proof page is fully interactive and powered by pure domain rules
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Card 1: 5-Step Journey */}
            <Link href="/journey" className="group">
              <Card className="p-4 sm:p-5 h-full hover:border-[var(--color-brand)] hover:shadow-md transition-all flex items-start gap-3">
                <span className="p-2.5 rounded-xl bg-[var(--color-brand-tint)] text-[var(--color-brand)] shrink-0 group-hover:scale-105 transition-transform">
                  <Zap className="w-5 h-5" />
                </span>
                <div className="space-y-1">
                  <h3 className="font-bold text-sm text-[var(--color-ink)] group-hover:text-[var(--color-brand)] transition-colors flex items-center gap-1">
                    5-Step Web Journey <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </h3>
                  <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                    Business ID lookup, multilingual AI Advisor, transparent pricing, Smart KYC, and live tracker clock.
                  </p>
                </div>
              </Card>
            </Link>

            {/* Card 2: WhatsApp Skin */}
            <Link href="/whatsapp" className="group">
              <Card className="p-4 sm:p-5 h-full hover:border-emerald-600 hover:shadow-md transition-all flex items-start gap-3">
                <span className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 shrink-0 group-hover:scale-105 transition-transform">
                  <MessageSquare className="w-5 h-5" />
                </span>
                <div className="space-y-1">
                  <h3 className="font-bold text-sm text-[var(--color-ink)] group-hover:text-emerald-700 transition-colors flex items-center gap-1">
                    WhatsApp Chat Journey <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </h3>
                  <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                    Responsive phone-frame skin driving the identical state machine and pricing routes with simulated KYC media.
                  </p>
                </div>
              </Card>
            </Link>

            {/* Card 3: Business Impact */}
            <Link href="/impact" className="group">
              <Card className="p-4 sm:p-5 h-full hover:border-blue-600 hover:shadow-md transition-all flex items-start gap-3">
                <span className="p-2.5 rounded-xl bg-blue-50 text-blue-600 shrink-0 group-hover:scale-105 transition-transform">
                  <BarChart3 className="w-5 h-5" />
                </span>
                <div className="space-y-1">
                  <h3 className="font-bold text-sm text-[var(--color-ink)] group-hover:text-blue-700 transition-colors flex items-center gap-1">
                    Business Case & Impact <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </h3>
                  <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                    Funnel chart, segment payback table, GSTIN unlock proof, scenario targets, and 3 strategic stop-rule gates.
                  </p>
                </div>
              </Card>
            </Link>

            {/* Card 4: Agent Console */}
            <Link href="/console" className="group">
              <Card className="p-4 sm:p-5 h-full hover:border-amber-600 hover:shadow-md transition-all flex items-start gap-3">
                <span className="p-2.5 rounded-xl bg-amber-50 text-amber-600 shrink-0 group-hover:scale-105 transition-transform">
                  <Headphones className="w-5 h-5" />
                </span>
                <div className="space-y-1">
                  <h3 className="font-bold text-sm text-[var(--color-ink)] group-hover:text-amber-700 transition-colors flex items-center gap-1">
                    Agent Operations Console <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </h3>
                  <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                    Live session callback queue (2h SLA) and 40 explainable propensity-ranked synthetic demo leads.
                  </p>
                </div>
              </Card>
            </Link>

            {/* Card 5: Trust & DPDP */}
            <Link href="/trust" className="group sm:col-span-2">
              <Card className="p-4 sm:p-5 h-full hover:border-slate-800 hover:shadow-md transition-all flex items-start gap-3 bg-gradient-to-r from-white to-slate-50">
                <span className="p-2.5 rounded-xl bg-slate-100 text-slate-800 shrink-0 group-hover:scale-105 transition-transform">
                  <ShieldCheck className="w-5 h-5" />
                </span>
                <div className="space-y-1">
                  <h3 className="font-bold text-sm text-[var(--color-ink)] group-hover:text-slate-900 transition-colors flex items-center gap-1">
                    Zero-Storage Privacy & DPDP Architecture <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </h3>
                  <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                    SVG data-flow diagram (&ldquo;Explain, Decide, Forget&rdquo;), 14 plain-language security controls, and stateless token model.
                  </p>
                </div>
              </Card>
            </Link>
          </div>
        </div>
      </section>

      {/* Five-step preview */}
      <section className="container pb-16">
        <Card className="max-w-2xl mx-auto text-center p-6">
          <h3 className="text-base font-bold text-[var(--color-ink)] mb-4">
            The 5-Step Sathi Journey
          </h3>
          <div className="flex flex-wrap justify-center gap-3">
            {[
              { n: 1, label: "Business ID", time: "< 1 min" },
              { n: 2, label: "AI Advisor", time: "~3 min" },
              { n: 3, label: "Quote", time: "~5 min" },
              { n: 4, label: "Smart KYC", time: "~10 min" },
              { n: 5, label: "Live Tracker", time: "5–8 days" },
            ].map((s) => (
              <div key={s.n} className="flex flex-col items-center gap-1 w-20">
                <div className="h-10 w-10 rounded-full bg-[var(--color-brand-tint)] text-[var(--color-brand)] flex items-center justify-center font-bold text-sm">
                  {s.n}
                </div>
                <span className="text-xs font-medium text-[var(--color-ink)] text-center leading-tight">{s.label}</span>
                <span className="text-[10px] text-[var(--color-muted)]">{s.time}</span>
              </div>
            ))}
          </div>
        </Card>
      </section>

      {/* Mobile sticky CTA */}
      <StickyCTA href="/journey" label={t("landing.cta")} />
    </div>
  );
}
