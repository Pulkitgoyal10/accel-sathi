"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Bookmark, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { PushPrompt } from "@/components/notifications/PushPrompt";
import { useLocale } from "@/context/LocaleContext";
import {
  ACCOUNT_EVENT,
  announceAccountChange,
  askNudge,
  fetchMe,
  saveJourneyState,
  saveQuoteToAccount,
  signOut,
  type JourneySnapshot,
  type NudgeQuestion,
  type SaveQuoteOutcome,
} from "@/lib/accountClient";
import type { AccountUser, MeResponse } from "@/lib/accountContract";
import { isSheetNudge, NudgeSheet, type SheetNudgeId } from "./NudgeSheet";

// The sheet (and its drawer library) loads the first time someone asks to save.
const SignInSheet = dynamic(() => import("./SignInSheet").then((m) => m.SignInSheet), { ssr: false });

/** When to ask again about someone still on the price step. The rule in Mongo decides what that earns. */
export const QUOTE_DWELL_SECONDS = 180;
const JOURNEY_SAVE_DELAY_MS = 800;

interface SaveProgressCardProps {
  snapshot: () => JourneySnapshot;
  step: number;
  /** True once an order exists: nothing is offered then. */
  locked: boolean;
  /** The signed quote on screen, if any. */
  quoteToken?: string;
  /** Add-on changes made on this visit to the price step. */
  addonChanges: number;
}

/**
 * The account side of the journey: the offer to keep progress, the nudges, and (once signed in)
 * keeping the saved journey up to date. None of it ever blocks the journey.
 */
export function SaveProgressCard({ snapshot, step, locked, quoteToken, addonChanges }: SaveProgressCardProps) {
  const { t } = useLocale();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  const [nudge, setNudge] = useState<SheetNudgeId | null>(null);
  const [savedToken, setSavedToken] = useState<string | undefined>();
  const [saveProblem, setSaveProblem] = useState<Exclude<SaveQuoteOutcome, "saved"> | null>(null);
  const stepRef = useRef(step);
  stepRef.current = step;
  const signedIn = me?.signedIn === true;

  useEffect(() => {
    let live = true;
    const load = () => void fetchMe().then((m) => live && setMe(m));
    load();
    window.addEventListener(ACCOUNT_EVENT, load);
    return () => {
      live = false;
      window.removeEventListener(ACCOUNT_EVENT, load);
    };
  }, []);

  // ---- nudges: only for guests, and only on the step that asked ----
  const guestKnown = me !== null && !me.signedIn;
  const ask = useCallback(async (question: NudgeQuestion) => {
    const asked = stepRef.current;
    const answer = await askNudge(question);
    // The server has started this rule's cooldown, so show it only if the visitor is still here.
    if (answer && isSheetNudge(answer.id) && stepRef.current === asked) setNudge(answer.id);
  }, []);

  useEffect(() => setNudge(null), [step]);

  useEffect(() => {
    if (!guestKnown || locked) return;
    if (step === 3) void ask({ moments: ["quote_shown"] });
    if (step === 4) void ask({ moments: ["kyc_started"] });
  }, [guestKnown, locked, step, ask]);

  useEffect(() => {
    if (!guestKnown || locked || step !== 3 || addonChanges === 0) return;
    void ask({ moments: ["quote_engaged"], addonChanges });
  }, [guestKnown, locked, step, addonChanges, ask]);

  useEffect(() => {
    if (!guestKnown || locked || step !== 3) return;
    const timer = setTimeout(() => void ask({ moments: ["quote_engaged"], secondsOnQuote: QUOTE_DWELL_SECONDS }), QUOTE_DWELL_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [guestKnown, locked, step, ask]);

  // ---- signed in: keep the saved journey current. Step 1 has nothing worth keeping. ----
  useEffect(() => {
    if (!signedIn || locked || step < 2) return;
    const timer = setTimeout(() => void saveJourneyState(snapshot()), JOURNEY_SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [signedIn, locked, step, snapshot]);

  const saveQuote = useCallback(async (token: string, keepalive = false) => {
    const outcome = await saveQuoteToAccount(token, keepalive);
    if (outcome === "saved") setSavedToken(token);
    return outcome;
  }, []);

  // Leaving the page with a price on screen: a signed-in visitor finds it waiting next time.
  useEffect(() => {
    if (!signedIn || locked || step !== 3 || !quoteToken || quoteToken === savedToken) return;
    const onHide = () => {
      if (document.visibilityState === "hidden") void saveQuote(quoteToken, true);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [signedIn, locked, step, quoteToken, savedToken, saveQuote]);

  const onSignedIn = useCallback(
    async (user: AccountUser) => {
      setMe((m) => ({ ok: true, otpMode: m?.otpMode ?? "live", signedIn: true, guest: false, user }));
      setNudge(null);
      const journeySaved = await saveJourneyState(snapshot());
      if (quoteToken) await saveQuote(quoteToken);
      announceAccountChange();
      return journeySaved;
    },
    [snapshot, quoteToken, saveQuote]
  );

  const openSignIn = useCallback(() => {
    setNudge(null);
    setUsed(true);
    setOpen(true);
  }, []);
  const dismissNudge = useCallback(() => setNudge(null), []);

  async function saveNow() {
    if (!quoteToken) return;
    setSaveProblem(null);
    const outcome = await saveQuote(quoteToken);
    if (outcome !== "saved") setSaveProblem(outcome);
  }

  async function leave() {
    if (await signOut()) {
      setMe((m) => (m ? { ...m, signedIn: false, user: undefined } : m));
      setSavedToken(undefined);
      announceAccountChange();
    }
  }

  // Sign-in unavailable (no database, say): offer nothing rather than a button that fails.
  if (!me) return null;
  const showCard = step === 3 && !locked;
  const quoteSaved = !!quoteToken && quoteToken === savedToken;

  return (
    <>
      {showCard && (
        <div className="mx-auto mb-4 flex w-full max-w-lg flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-white p-4" data-testid="save-progress">
          {me.signedIn && me.user ? (
            <>
              <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[var(--color-ink)]">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--color-success)]" aria-hidden="true" />
                <span className="break-words">{t("signIn.signedInAs", { name: me.user.name || me.user.contact })}</span>
              </p>
              <button type="button" className="min-h-[44px] text-sm font-semibold text-[var(--color-muted)] underline" onClick={leave}>
                {t("signIn.signOut")}
              </button>
              {quoteSaved ? (
                <p role="status" className="w-full text-sm text-[var(--color-success)]" data-testid="quote-saved">
                  {t("signIn.quoteSaved")}
                </p>
              ) : (
                quoteToken && (
                  <Button type="button" variant="secondary" className="min-h-[44px] w-full text-sm" onClick={saveNow}>
                    <Bookmark className="h-4 w-4" aria-hidden="true" />
                    {t("signIn.saveQuote")}
                  </Button>
                )
              )}
              {quoteSaved && (
                <div className="w-full">
                  <PushPrompt />
                </div>
              )}
              {saveProblem === "failed" && (
                <p role="alert" className="w-full text-sm text-[var(--color-danger)]">
                  {t("signIn.quoteSaveFailed")}
                </p>
              )}
              {saveProblem === "consent_off" && (
                <p role="alert" className="w-full text-sm text-[var(--color-ink)]">
                  {t("account.savingOff")}{" "}
                  <Link href="/account/privacy" className="font-semibold underline">
                    {t("account.privacyLink")}
                  </Link>
                </p>
              )}
            </>
          ) : (
            <>
              <p className="min-w-0 flex-1 basis-48 text-sm text-[var(--color-muted)]">{t("signIn.cardText")}</p>
              <Button type="button" variant="secondary" className="min-h-[44px] text-sm" onClick={openSignIn}>
                <Bookmark className="h-4 w-4" aria-hidden="true" />
                {t("signIn.save")}
              </Button>
            </>
          )}
        </div>
      )}
      {nudge && !open && !me.signedIn && <NudgeSheet id={nudge} onSignIn={openSignIn} onDismiss={dismissNudge} />}
      {used && <SignInSheet open={open} onOpenChange={setOpen} otpMode={me.otpMode} onSignedIn={onSignedIn} />}
    </>
  );
}
