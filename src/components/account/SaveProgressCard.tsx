"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Bookmark, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useLocale } from "@/context/LocaleContext";
import { fetchMe, saveJourneyState, signOut, type JourneySnapshot } from "@/lib/accountClient";
import type { AccountUser, MeResponse } from "@/lib/accountContract";

// The sheet (and its drawer library) loads the first time someone taps Save.
const SignInSheet = dynamic(() => import("./SignInSheet").then((m) => m.SignInSheet), { ssr: false });

/** The offer to keep progress, shown with a price. It never blocks the journey. */
export function SaveProgressCard({ snapshot }: { snapshot: () => JourneySnapshot }) {
  const { t } = useLocale();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);

  useEffect(() => {
    let live = true;
    fetchMe().then((m) => live && setMe(m));
    return () => {
      live = false;
    };
  }, []);

  const onSignedIn = useCallback(
    async (user: AccountUser) => {
      setMe((m) => ({ ok: true, otpMode: m?.otpMode ?? "live", signedIn: true, guest: false, user }));
      return saveJourneyState(snapshot());
    },
    [snapshot]
  );

  async function leave() {
    if (await signOut()) setMe((m) => (m ? { ...m, signedIn: false, user: undefined } : m));
  }

  // Sign-in unavailable (no database, say): offer nothing rather than a button that fails.
  if (!me) return null;

  return (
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
        </>
      ) : (
        <>
          <p className="min-w-0 flex-1 basis-48 text-sm text-[var(--color-muted)]">{t("signIn.cardText")}</p>
          <Button
            type="button"
            variant="secondary"
            className="min-h-[44px] text-sm"
            onClick={() => {
              setUsed(true);
              setOpen(true);
            }}
          >
            <Bookmark className="h-4 w-4" aria-hidden="true" />
            {t("signIn.save")}
          </Button>
        </>
      )}
      {used && <SignInSheet open={open} onOpenChange={setOpen} otpMode={me.otpMode} onSignedIn={onSignedIn} />}
    </div>
  );
}
