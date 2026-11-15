"use client";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StickyCTA } from "@/components/ui/StickyCTA";
import { useLocale } from "@/context/LocaleContext";
import { TrendingDown, Clock, FileText } from "lucide-react";

// Hard-coded for P2 — will be replaced from public/aggregates.json in P9
const LEAK_CARDS = [
  {
    icon: TrendingDown,
    labelKey: "landing.leak.visits" as const,
    value: 827,
    description: "Leads unreachable after 3 attempts",
    color: "text-[var(--color-brand)]",
  },
  {
    icon: Clock,
    labelKey: "landing.leak.quotes" as const,
    value: 385,
    description: "Dropped at quote stage — price too high or no time",
    color: "text-[var(--color-warning)]",
  },
  {
    icon: FileText,
    labelKey: "landing.leak.kyc" as const,
    value: 273,
    description: "KYC incomplete or delayed beyond 21 days",
    color: "text-[var(--color-danger)]",
  },
];

export default function LandingPage() {
  const { t } = useLocale();

  return (
    <div className="has-sticky-cta">
      {/* Hero */}
      <section className="container pt-12 pb-10 md:pt-20 md:pb-16">
        <div className="max-w-2xl mx-auto text-center">
          {/* Badge */}
          <span className="inline-flex items-center rounded-full bg-[var(--color-brand-tint)] px-3 py-1 text-xs font-semibold text-[var(--color-brand)] mb-6">
            Airtel SYNC | YTL Hackathon 2026 · Track A
          </span>

          {/* Headline */}
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-[var(--color-ink)] leading-tight mb-4">
            {t("landing.headline")}
          </h1>
          <p className="text-base sm:text-lg text-[var(--color-muted)] mb-8 max-w-lg mx-auto leading-relaxed">
            {t("landing.sub")}
          </p>

          {/* Desktop CTA */}
          <div className="hidden md:flex justify-center">
            <Button size="lg" asChild className="max-w-xs">
              <Link href="/journey">{t("landing.cta")}</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Stats strip */}
      <section className="border-y border-[var(--color-border)] bg-white py-6">
        <div className="container">
          <div className="grid grid-cols-3 gap-4 max-w-xl mx-auto text-center">
            <div>
              <p className="text-2xl font-extrabold text-[var(--color-brand)]">7.4%</p>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">Lead-to-activate</p>
            </div>
            <div>
              <p className="text-2xl font-extrabold text-[var(--color-ink)]">17.6</p>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">Days to activate</p>
            </div>
            <div>
              <p className="text-2xl font-extrabold text-[var(--color-ink)]">3×</p>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">Status calls/customer</p>
            </div>
          </div>
        </div>
      </section>

      {/* Leak cards */}
      <section className="container py-10">
        <h2 className="text-lg font-bold text-[var(--color-ink)] mb-6 text-center">
          {t("landing.leaks")}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl mx-auto">
          {LEAK_CARDS.map(({ icon: Icon, labelKey, value, description, color }) => (
            <Card key={labelKey} className="text-center">
              <Icon className={`h-7 w-7 mx-auto mb-3 ${color}`} />
              <p className="text-3xl font-extrabold text-[var(--color-ink)]">
                {value.toLocaleString("en-IN")}
              </p>
              <p className="text-sm font-semibold text-[var(--color-ink)] mt-1">{t(labelKey)}</p>
              <p className="text-xs text-[var(--color-muted)] mt-1 leading-snug">{description}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Five-step preview */}
      <section className="container pb-16">
        <Card className="max-w-2xl mx-auto text-center">
          <h3 className="text-base font-bold text-[var(--color-ink)] mb-4">The Sathi journey</h3>
          <div className="flex flex-wrap justify-center gap-3">
            {[
              { n: 1, label: "Business ID",   time: "< 1 min" },
              { n: 2, label: "AI Advisor",    time: "~3 min"  },
              { n: 3, label: "Quote",         time: "~5 min"  },
              { n: 4, label: "Smart KYC",     time: "~10 min" },
              { n: 5, label: "Live Tracker",  time: "5–8 days"},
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
      <StickyCTA>
        <Link href="/journey" className="w-full text-center">
          {t("landing.cta")}
        </Link>
      </StickyCTA>
    </div>
  );
}
