"use client";

import React from "react";
import Link from "next/link";
import { ChevronRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { useLocale } from "@/context/LocaleContext";
import { announceAccountChange, signOut } from "@/lib/accountClient";
import type { Overview } from "@/lib/accountContract";
import { AccountShell, card } from "./AccountShell";
import { primaryLink, SavedQuoteBlock } from "./SavedQuoteBlock";
import { useAccountOverview } from "./useAccountOverview";

export function AccountView() {
  const { t } = useLocale();
  const { state, retry } = useAccountOverview();

  return (
    <AccountShell title={t("account.title")} state={state} onRetry={retry}>
      {state.status === "ready" && <Sections overview={state.overview} />}
    </AccountShell>
  );
}

const heading = "text-base font-bold text-[var(--color-ink)]";
const muted = "mt-1 text-sm text-[var(--color-muted)]";

function Sections({ overview }: { overview: Overview }) {
  const { t } = useLocale();
  const { user, quotes, businessProfile: profile, consents } = overview;

  async function leave() {
    if (await signOut()) announceAccountChange();
  }

  return (
    <>
      <div className={card}>
        <p className="break-words text-base font-semibold text-[var(--color-ink)]">{t("signIn.signedInAs", { name: user.name || user.contact })}</p>
        {user.name && <p className={muted}>{user.contact}</p>}
      </div>

      <section className={card} aria-labelledby="quotes-title">
        <h2 id="quotes-title" className={heading}>
          {t("account.quotesTitle")}
        </h2>
        {!consents.save_progress ? (
          <p className={muted}>
            {t("account.savingOff")}{" "}
            <Link href="/account/privacy" className="font-semibold text-[var(--color-ink)] underline">
              {t("account.privacyLink")}
            </Link>
          </p>
        ) : quotes.length === 0 ? (
          <>
            <p className={muted}>{t("account.quotesEmpty")}</p>
            <Link href="/journey" className={`${primaryLink} mt-3 w-full`}>
              {t("resume.fresh")}
            </Link>
          </>
        ) : (
          <ul className="mt-3 space-y-3">
            {quotes.map((q) => (
              <li key={q.id}>
                <SavedQuoteBlock quote={q} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="orders-title" data-testid="account-orders">
        <h2 id="orders-title" className={heading}>
          {t("account.ordersTitle")}
        </h2>
        <p className={muted}>{t("account.ordersText")}</p>
        <Link href="/account/orders" className={`${primaryLink} mt-3 w-full`}>
          {t("account.ordersLink")}
        </Link>
      </section>
      <section className={card} aria-labelledby="notes-title">
        <h2 id="notes-title" className={heading}>
          {t("account.notificationsTitle")}
        </h2>
        <p className={muted}>{t("account.notificationsText")}</p>
        <Link href="/account/notifications" className={`${primaryLink} mt-3 w-full`}>
          {t("account.notificationsLink")}
        </Link>
      </section>

      <section className={card} aria-labelledby="profile-title" data-testid="account-profile">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="profile-title" className={heading}>
            {t("account.profileTitle")}
          </h2>
          {profile?.demo && <Pill variant="simulated">{t("resume.demo")}</Pill>}
        </div>
        {!profile ? (
          <p className={muted}>{t("account.profileEmpty")}</p>
        ) : (
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <Row label={t("account.profileType")} value={profile.segment ? t(`receipt.segment_${profile.segment}`) : "—"} />
            <Row label={t("account.profilePeople")} value={String(profile.employees ?? "—")} />
            <Row label={t("account.profileSites")} value={String(profile.sites ?? "—")} />
            <Row label="GSTIN" value={profile.hasGstin ? (profile.gstinMasked ?? "—") : t("account.profileNoGstin")} />
          </dl>
        )}
      </section>

      <Link href="/account/privacy" className={`${card} flex min-h-[44px] items-center justify-between gap-3`} data-testid="privacy-link">
        <span className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink)]">
          <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--color-success)]" aria-hidden="true" />
          {t("account.privacyLink")}
        </span>
        <ChevronRight className="h-5 w-5 text-[var(--color-muted)]" aria-hidden="true" />
      </Link>

      <Button type="button" variant="outline" className="min-h-[44px] w-full text-sm" onClick={leave}>
        {t("signIn.signOut")}
      </Button>
    </>
  );
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <>
    <dt className="text-[var(--color-muted)]">{label}</dt>
    <dd className="break-all font-semibold text-[var(--color-ink)]">{value}</dd>
  </>
);
