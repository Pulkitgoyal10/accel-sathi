"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Sheet, SheetContent } from "@/components/ui/Sheet";
import { useLocale } from "@/context/LocaleContext";
import { announceAccountChange, changeConsent, deleteMyAccount, downloadMyData } from "@/lib/accountClient";
import { CONSENT_KEYS, type ConsentKey, type Overview } from "@/lib/accountContract";
import { clearJourneyStorage } from "@/lib/journeyStorage";
import { saveBrowsePicks } from "@/lib/browsePick";
import { AccountShell, card } from "./AccountShell";
import { useAccountOverview } from "./useAccountOverview";

/** Switching these off removes stored data, so we ask first. */
const REMOVES_DATA: readonly ConsentKey[] = ["save_progress", "notifications", "analytics"];

export function PrivacyCenter() {
  const { t } = useLocale();
  const { state, setState, retry } = useAccountOverview();
  const [deleted, setDeleted] = useState(false);

  // The delete button is near the end of the page: without this the confirmation is off screen.
  useEffect(() => {
    if (deleted) window.scrollTo(0, 0);
  }, [deleted]);

  if (deleted) {
    return (
      <div className="min-h-[calc(100dvh-4rem)] bg-[var(--color-background)] px-3 py-6">
        <div className={`${card} mx-auto max-w-2xl`} role="status" data-testid="account-deleted">
          <h1 className="text-xl font-bold text-[var(--color-ink)]">{t("account.deletedTitle")}</h1>
          <p className="mt-2 text-sm text-[var(--color-muted)]">{t("account.deletedBody")}</p>
          <Link href="/" className="mt-3 inline-flex min-h-[44px] items-center text-sm font-semibold text-[var(--color-ink)] underline">
            {t("account.goHome")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <AccountShell title={t("account.privacyTitle")} state={state} onRetry={retry}>
      {state.status === "ready" && (
        <Controls
          overview={state.overview}
          onConsents={(consents) => setState({ status: "ready", overview: { ...state.overview, consents } })}
          onDeleted={() => setDeleted(true)}
        />
      )}
    </AccountShell>
  );
}

interface ControlsProps {
  overview: Overview;
  onConsents: (consents: Overview["consents"]) => void;
  onDeleted: () => void;
}

function Controls({ overview, onConsents, onDeleted }: ControlsProps) {
  const { t } = useLocale();
  const [busy, setBusy] = useState<ConsentKey | "export" | "delete" | null>(null);
  const [asking, setAsking] = useState<ConsentKey | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<"consent" | "export" | "delete" | null>(null);
  const [downloaded, setDownloaded] = useState(false);

  async function apply(purpose: ConsentKey, granted: boolean) {
    setAsking(null);
    setBusy(purpose);
    setError(null);
    const consents = await changeConsent(purpose, granted);
    setBusy(null);
    if (consents) onConsents(consents);
    else setError("consent");
  }

  function toggle(purpose: ConsentKey) {
    const on = overview.consents[purpose];
    if (on && REMOVES_DATA.includes(purpose)) return setAsking(purpose);
    void apply(purpose, !on);
  }

  async function download() {
    setBusy("export");
    setError(null);
    setDownloaded(false);
    const ok = await downloadMyData();
    setBusy(null);
    if (ok) setDownloaded(true);
    else setError("export");
  }

  async function remove() {
    setBusy("delete");
    setError(null);
    const ok = await deleteMyAccount();
    setBusy(null);
    if (!ok) return setError("delete");
    setConfirmDelete(false);
    clearJourneyStorage();
    saveBrowsePicks([]);
    onDeleted();
    announceAccountChange();
  }

  const alert = (kind: "consent" | "export" | "delete") =>
    error === kind && (
      <p role="alert" className="mt-2 text-sm text-[var(--color-danger)]">
        {t(`account.error_${kind}`)}
      </p>
    );

  return (
    <>
      <section className={card} aria-labelledby="consent-title">
        <h2 id="consent-title" className="text-base font-bold text-[var(--color-ink)]">
          {t("account.consentTitle")}
        </h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">{t("account.consentIntro")}</p>
        <ul className="mt-2 divide-y divide-[var(--color-border)]">
          {CONSENT_KEYS.map((key) => {
            const on = overview.consents[key];
            return (
              <li key={key} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p id={`consent-${key}-label`} className="text-sm font-semibold text-[var(--color-ink)]">
                    {t(`account.consent_${key}`)}
                  </p>
                  <p id={`consent-${key}-help`} className="mt-0.5 text-xs text-[var(--color-muted)]">
                    {t(`account.consent_${key}_help`)}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-labelledby={`consent-${key}-label`}
                  aria-describedby={`consent-${key}-help`}
                  disabled={busy !== null}
                  onClick={() => toggle(key)}
                  data-testid={`consent-${key}`}
                  className="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg disabled:opacity-60"
                >
                  <span className={`relative block h-7 w-12 rounded-full ${on ? "bg-[var(--color-success)]" : "bg-gray-400"}`}>
                    <span className={`absolute top-0.5 block h-6 w-6 rounded-full bg-white shadow transition-[left] motion-reduce:transition-none ${on ? "left-[22px]" : "left-0.5"}`} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {alert("consent")}
      </section>

      <section className={card} aria-labelledby="export-title">
        <h2 id="export-title" className="text-base font-bold text-[var(--color-ink)]">
          {t("account.exportTitle")}
        </h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">{t("account.exportBody")}</p>
        <Button type="button" variant="outline" className="mt-3 min-h-[44px] w-full text-sm" loading={busy === "export"} disabled={busy !== null} onClick={download}>
          {t("account.exportButton")}
        </Button>
        {downloaded && (
          <p role="status" className="mt-2 text-sm text-[var(--color-success)]">
            {t("account.exportDone")}
          </p>
        )}
        {alert("export")}
      </section>

      <section className={card} aria-labelledby="delete-title">
        <h2 id="delete-title" className="text-base font-bold text-[var(--color-ink)]">
          {t("account.deleteTitle")}
        </h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">{t("account.deleteBody")}</p>
        <Button type="button" variant="outline" className="mt-3 min-h-[44px] w-full border-[var(--color-danger)] text-sm text-[var(--color-danger)]" disabled={busy !== null} onClick={() => setConfirmDelete(true)}>
          {t("account.deleteButton")}
        </Button>
      </section>

      <Link href="/account" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-[var(--color-ink)] underline">
        {t("account.backToAccount")}
      </Link>

      <Sheet open={asking !== null} onOpenChange={(next) => !next && setAsking(null)}>
        {asking && (
          <SheetContent side="bottom" title={t("account.offTitle", { name: t(`account.consent_${asking}`) })} closeLabel={t("signIn.close")}>
            <p className="text-sm text-[var(--color-ink)]">{t(`account.off_${asking}`)}</p>
            <Button type="button" size="lg" className="text-base" onClick={() => void apply(asking, false)}>
              {t("account.offConfirm")}
            </Button>
            <Button type="button" variant="outline" className="min-h-[44px] text-sm" onClick={() => setAsking(null)}>
              {t("account.keepOn")}
            </Button>
          </SheetContent>
        )}
      </Sheet>

      <Sheet open={confirmDelete} onOpenChange={(next) => busy !== "delete" && setConfirmDelete(next)}>
        <SheetContent side="bottom" title={t("account.deleteConfirmTitle")} closeLabel={t("signIn.close")}>
          <p className="text-sm text-[var(--color-ink)]">{t("account.deleteConfirmBody")}</p>
          {alert("delete")}
          <Button type="button" size="lg" className="text-base" loading={busy === "delete"} disabled={busy !== null} onClick={remove}>
            {t("account.deleteConfirm")}
          </Button>
          <Button type="button" variant="outline" className="min-h-[44px] text-sm" disabled={busy === "delete"} onClick={() => setConfirmDelete(false)}>
            {t("account.deleteCancel")}
          </Button>
        </SheetContent>
      </Sheet>
    </>
  );
}
