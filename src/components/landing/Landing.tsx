"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Bug, Lock } from "lucide-react";
import { NumberTicker } from "@/components/motion/NumberTicker";
import { fadeUp, stagger } from "@/components/motion/presets";
import { categoryKey } from "@/components/products/labels";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { StickyCTA } from "@/components/ui/StickyCTA";
import { useLocale } from "@/context/LocaleContext";
import aggregates from "@/data/aggregates.json";
import { readSavedProgress } from "@/lib/journeyStorage";
import { HeroVisual } from "./HeroVisual";
import { HowSathiDecides } from "./HowSathiDecides";

// Loaded after the page, so the landing page does not carry the account code in its first load.
const AccountResumeCard = dynamic(() => import("@/components/account/AccountResumeCard").then((m) => m.AccountResumeCard), { ssr: false });

export interface LandingCategory {
  category: string;
  /** The first product in the category lends it its photo. */
  productId: string;
  count: number;
}

const link =
  "inline-flex min-h-[44px] items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[#B30022] underline underline-offset-4";

export function Landing({ categories }: { categories: LandingCategory[] }) {
  const { t } = useLocale();
  // E1: a visitor with saved progress in this tab sees a "Continue your order" card.
  const [savedStep, setSavedStep] = useState<number | undefined>(undefined);
  // V3b: a signed-in visitor's account card replaces the this-tab card.
  const [accountCard, setAccountCard] = useState(false);

  useEffect(() => {
    document.title = "Accel Sathi — Business Telecom, One Sitting";
    setSavedStep(readSavedProgress());
  }, []);

  const { funnel, avoidableLeaks, metadata } = aggregates;
  const tiles = [
    { label: t("home.statConversion"), value: funnel.overallConversionRate, decimals: 2, suffix: "%" },
    { label: t("home.statInstall"), value: metadata.avgInstallationDays, decimals: 1 },
    { label: t("home.statCalls"), value: metadata.avgChaseCalls, decimals: 0 },
    {
      label: t("home.statAvoidable"),
      value: avoidableLeaks.totalAvoidable,
      decimals: 0,
      note: t("home.ofDrops", { n: avoidableLeaks.totalDrops.toLocaleString("en-IN") }),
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

      <section className="container grid items-center gap-4 pt-6 pb-8 md:grid-cols-2 md:pt-14 md:pb-12">
        <div className="space-y-4 text-center md:text-left">
          <div className={`${fadeUp} flex flex-wrap items-center justify-center gap-2 md:justify-start`}>
            <span className="inline-flex items-center rounded-full bg-[var(--color-brand-tint)] px-3 py-1 text-xs font-semibold text-[#9B001D]">
              Airtel SYNC | YTL Hackathon 2026 · Track A &ldquo;Project Udyam Digital&rdquo;
            </span>
            <Pill variant="valid">GSTIN-Optional</Pill>
          </div>
          <h1 className={`${fadeUp} text-2xl font-extrabold leading-snug tracking-tight sm:text-3xl lg:text-4xl`} style={stagger(1)}>
            {t("home.pitch")}
          </h1>
          <div className={`${fadeUp} flex flex-col gap-3 sm:flex-row sm:justify-center md:justify-start`} style={stagger(2)}>
            <Button size="lg" asChild className="sm:w-auto">
              <Link href="/journey">
                {t("home.getPrice")} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild className="bg-white sm:w-auto">
              <Link href="/products">{t("home.browse")}</Link>
            </Button>
          </div>
          <p className="text-xs text-[var(--color-muted)]">{t("home.getPriceNote")}</p>
          <Link href="/products?nogstin=1" className={link}>
            {t("browse.landingLink")}
          </Link>
        </div>
        <HeroVisual />
      </section>

      <section className="border-y border-[var(--color-border)] bg-white py-8" aria-labelledby="values-title">
        <div className="container space-y-4">
          <h2 id="values-title" className="text-center text-xl font-bold">
            {t("home.valuesTitle")}
          </h2>
          <dl className="mx-auto grid max-w-4xl grid-cols-2 gap-3 md:grid-cols-4" data-testid="value-tiles">
            {tiles.map((tile) => (
              <div key={tile.label} className="flex flex-col-reverse justify-end rounded-2xl bg-[var(--color-bg)] p-4 text-center">
                <dt className="mt-1 text-xs leading-snug text-[var(--color-muted)]">
                  {tile.label}
                  {tile.note && <span className="block">{tile.note}</span>}
                </dt>
                <dd className="text-3xl font-extrabold">
                  <NumberTicker value={tile.value} decimals={tile.decimals} suffix={tile.suffix} />
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-center text-xs text-[var(--color-muted)]">
            {t("home.valuesSource", { leads: metadata.totalLeadsProcessed.toLocaleString("en-IN") })}
          </p>
        </div>
      </section>

      <section className="container space-y-3 py-8" aria-labelledby="categories-title">
        <h2 id="categories-title" className="text-xl font-bold">
          {t("home.categoriesTitle")}
        </h2>
        <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2" data-testid="category-carousel">
          {categories.map((c) => (
            <li key={c.category} className="w-56 shrink-0 snap-start">
              <Link
                href={`/products?category=${encodeURIComponent(c.category)}&nogstin=0`}
                className="motion-lift block overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white"
              >
                <Image
                  src={`/products/${c.productId}/1.webp`}
                  alt=""
                  width={448}
                  height={299}
                  sizes="224px"
                  className="aspect-[3/2] h-auto w-full object-cover"
                />
                <span className="block p-3">
                  <span className="block text-sm font-bold">{t(categoryKey(c.category))}</span>
                  <span className="block text-xs text-[var(--color-muted)]">{t("home.categoryCount", { n: c.count })}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-xs text-[var(--color-muted)]">{t("products.photoNote")}</p>
      </section>

      <HowSathiDecides />

      <section className="border-y border-[var(--color-border)] bg-white py-6" aria-labelledby="trust-title">
        <div className="container space-y-2 text-center">
          <h2 id="trust-title" className="text-lg font-bold">
            {t("home.trustTitle")}
          </h2>
          <ul className="flex flex-wrap justify-center gap-3" data-testid="trust-strip">
            {[
              { href: "/verify", label: t("home.trustVerify"), Icon: BadgeCheck },
              { href: "/break-it", label: t("home.trustBreak"), Icon: Bug },
              { href: "/account/privacy", label: t("home.trustPrivacy"), Icon: Lock },
            ].map(({ href, label, Icon }) => (
              <li key={href}>
                <Link href={href} className="motion-lift inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--color-border)] px-4 text-sm font-semibold">
                  <Icon className="h-4 w-4 text-[var(--color-brand)]" aria-hidden="true" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <nav className="container pt-6 pb-16 text-center" aria-label={t("home.moreTitle")}>
        <p className="text-sm font-bold">{t("home.moreTitle")}</p>
        <ul className="flex flex-wrap justify-center gap-x-3">
          {[
            ["/whatsapp", t("home.moreWhatsapp")],
            ["/impact", t("home.moreImpact")],
            ["/console", t("home.moreConsole")],
          ].map(([href, label]) => (
            <li key={href}>
              <Link href={href} className={link}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <StickyCTA href="/journey" label={t("home.getPrice")} />
    </div>
  );
}
