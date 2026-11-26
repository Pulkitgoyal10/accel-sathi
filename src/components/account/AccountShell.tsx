"use client";

/** The frame shared by /account and the Privacy Center: loading, error and sign-in required. */
import React, { useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/Button";
import { useLocale } from "@/context/LocaleContext";
import { announceAccountChange } from "@/lib/accountClient";
import type { AccountState } from "./useAccountOverview";

const SignInSheet = dynamic(() => import("./SignInSheet").then((m) => m.SignInSheet), { ssr: false });

export const card = "rounded-[var(--radius-card)] border border-[var(--color-border)] bg-white p-4";

interface AccountShellProps {
  title: string;
  state: AccountState;
  onRetry: () => void;
  children: React.ReactNode;
}

export function AccountShell({ title, state, onRetry, children }: AccountShellProps) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-[var(--color-background)] px-3 py-4 sm:px-4 sm:py-6">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
        <h1 className="text-xl font-bold text-[var(--color-ink)]">{title}</h1>

        {state.status === "loading" && (
          <p role="status" aria-busy="true" className={`${card} text-sm text-[var(--color-muted)]`}>
            {t("account.loading")}
          </p>
        )}

        {state.status === "error" && (
          <div role="alert" className={card}>
            <p className="text-sm text-[var(--color-ink)]">{t("account.loadError")}</p>
            <Button type="button" variant="outline" className="mt-3 min-h-[44px] text-sm" onClick={onRetry}>
              {t("account.retry")}
            </Button>
          </div>
        )}

        {state.status === "signed_out" && (
          <div className={card} data-testid="account-signed-out">
            <p className="text-base font-semibold text-[var(--color-ink)]">{t("account.signInTitle")}</p>
            <p className="mt-1 text-sm text-[var(--color-muted)]">{t("account.signInBody")}</p>
            <Button
              type="button"
              size="lg"
              className="mt-3 text-base"
              onClick={() => {
                setUsed(true);
                setOpen(true);
              }}
            >
              {t("account.signInButton")}
            </Button>
          </div>
        )}

        {state.status === "ready" && children}

        {used && (
          <SignInSheet
            open={open}
            onOpenChange={(next) => {
              setOpen(next);
              // Reload once the sheet is closed, so its "signed in" step stays on screen until then.
              if (!next) announceAccountChange();
            }}
            otpMode={state.status === "signed_out" ? state.otpMode : "demo"}
            doneText={t("account.signedInDone")}
            onSignedIn={async () => true}
          />
        )}
      </div>
    </div>
  );
}
