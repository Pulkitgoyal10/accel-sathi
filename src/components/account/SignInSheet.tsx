"use client";

/** Email or phone, then a code, then done. "Continue as guest" stays on screen until signed in. */
import React, { useEffect, useRef, useState } from "react";
import { Drawer } from "vaul";
import { CheckCircle2, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { useLocale } from "@/context/LocaleContext";
import { requestCode, submitCode, type SignInError } from "@/lib/accountClient";
import type { AccountUser } from "@/lib/accountContract";

type Step = "contact" | "code" | "done";
type Channel = "email" | "phone";

const field =
  "w-full min-h-[48px] rounded-xl border border-[var(--color-border)] bg-white px-3.5 text-base text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand)]";

interface SignInSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Phone sign-in is offered only when codes are shown on screen. */
  otpMode: "demo" | "live";
  /** Replaces the journey wording on the last step, for pages that are not the journey. */
  doneText?: string;
  /** Runs after sign-in; resolves to true if the journey was also saved to the account. */
  onSignedIn: (user: AccountUser) => Promise<boolean>;
}

export function SignInSheet({ open, onOpenChange, otpMode, onSignedIn, doneText }: SignInSheetProps) {
  const { t, locale } = useLocale();
  const [step, setStep] = useState<Step>("contact");
  const [channel, setChannel] = useState<Channel>("email");
  const [contact, setContact] = useState("");
  const [consent, setConsent] = useState(false);
  const [code, setCode] = useState("");
  const [demoCode, setDemoCode] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SignInError | null>(null);
  const [user, setUser] = useState<AccountUser | null>(null);
  const [saved, setSaved] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);

  // Nothing typed here outlives the sheet.
  useEffect(() => {
    if (open) return;
    setStep("contact");
    setContact("");
    setConsent(false);
    setCode("");
    setDemoCode(undefined);
    setError(null);
    setBusy(false);
  }, [open]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    if (busy || !consent) return;
    setBusy(true);
    setError(null);
    const res = await requestCode(channel, contact);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setDemoCode(res.demoCode);
    setCode("");
    setStep("code");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (busy || code.length !== 6) return;
    setBusy(true);
    setError(null);
    const res = await submitCode(channel, contact, code, locale);
    if (!res.ok) {
      setBusy(false);
      return setError(res.error);
    }
    setSaved(await onSignedIn(res.user));
    setUser(res.user);
    setBusy(false);
    setStep("done");
  }

  const pickChannel = (next: Channel) => {
    setChannel(next);
    setContact("");
    setError(null);
  };

  const errorBox = error && (
    <p role="alert" className="rounded-xl bg-[var(--color-brand-tint)] px-3.5 py-2.5 text-sm font-medium text-[#9B001D]" data-testid="signin-error">
      {t(`signIn.error_${error}`)}
    </p>
  );

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Drawer.Content
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full flex-col rounded-t-[var(--radius-card)] bg-white shadow-2xl outline-none md:max-w-lg"
          aria-describedby={undefined}
          data-testid="signin-sheet"
        >
          <div className="mx-auto mt-2 h-1.5 w-12 shrink-0 rounded-full bg-[var(--color-border)]" aria-hidden="true" />
          <div className="flex flex-col gap-3 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2">
            <div className="flex items-center justify-between gap-3">
              <Drawer.Title className="text-lg font-bold text-[var(--color-ink)]">
                {t(step === "done" ? "signIn.doneTitle" : step === "code" ? "signIn.codeTitle" : "signIn.title")}
              </Drawer.Title>
              <Drawer.Close
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--color-muted)]"
                aria-label={t("signIn.close")}
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </Drawer.Close>
            </div>

            {step === "contact" && (
              <form onSubmit={send} className="flex flex-col gap-3" noValidate>
                <p className="text-sm text-[var(--color-muted)]">{t("signIn.intro")}</p>
                {otpMode === "demo" && (
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("signIn.method")}>
                    {(["email", "phone"] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-pressed={channel === c}
                        onClick={() => pickChannel(c)}
                        className={`min-h-[44px] rounded-xl border text-sm font-semibold ${channel === c ? "border-[var(--color-brand)] bg-[var(--color-brand-tint)] text-[#9B001D]" : "border-[var(--color-border)] text-[var(--color-ink)]"}`}
                      >
                        {t(c === "email" ? "signIn.useEmail" : "signIn.usePhone")}
                      </button>
                    ))}
                  </div>
                )}
                <label className="flex flex-col gap-1 text-sm font-semibold text-[var(--color-ink)]">
                  {t(channel === "email" ? "signIn.emailLabel" : "signIn.phoneLabel")}
                  <input
                    key={channel}
                    className={field}
                    type={channel === "email" ? "email" : "tel"}
                    inputMode={channel === "email" ? "email" : "tel"}
                    autoComplete={channel === "email" ? "email" : "tel-national"}
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={channel === "email" ? 254 : 16}
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                  />
                </label>
                <label className="flex min-h-[44px] items-start gap-3 text-sm leading-relaxed text-[var(--color-ink)]">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-brand)]"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  <span>{t("signIn.consent")}</span>
                </label>
                {errorBox}
                <Button type="submit" size="lg" className="text-base" loading={busy} disabled={busy || !consent || contact.trim().length < 3}>
                  {t(busy ? "signIn.sending" : "signIn.sendCode")}
                </Button>
              </form>
            )}

            {step === "code" && (
              <form onSubmit={verify} className="flex flex-col gap-3" noValidate>
                {demoCode && (
                  <div className="rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-background)] p-3" data-testid="demo-code">
                    <Pill variant="simulated">{t("signIn.demoLabel")}</Pill>
                    <p className="mt-1 font-mono text-2xl font-bold tracking-[0.3em] text-[var(--color-ink)]">{demoCode}</p>
                    <p className="text-xs text-[var(--color-muted)]">{t("signIn.demoNote")}</p>
                  </div>
                )}
                <label className="flex flex-col gap-1 text-sm font-semibold text-[var(--color-ink)]">
                  {t("signIn.codeLabel")}
                  <input
                    ref={codeRef}
                    className={`${field} font-mono tracking-[0.3em]`}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  />
                </label>
                <p className="text-xs text-[var(--color-muted)]">{t("signIn.codeNote")}</p>
                {errorBox}
                <Button type="submit" size="lg" className="text-base" loading={busy} disabled={busy || code.length !== 6}>
                  {t(busy ? "signIn.verifying" : "signIn.verify")}
                </Button>
                <div className="flex flex-wrap justify-between gap-2">
                  <button type="button" className="min-h-[44px] text-sm font-semibold text-[var(--color-ink)] underline" onClick={() => { setStep("contact"); setError(null); }}>
                    {t("signIn.change")}
                  </button>
                  <button type="button" className="min-h-[44px] text-sm font-semibold text-[var(--color-ink)] underline" disabled={busy} onClick={() => send()}>
                    {t("signIn.resend")}
                  </button>
                </div>
              </form>
            )}

            {step === "done" && user && (
              <div className="flex flex-col items-center gap-3 py-2 text-center" role="status">
                <CheckCircle2 className="h-10 w-10 text-[var(--color-success)]" aria-hidden="true" />
                <p className="text-base font-semibold text-[var(--color-ink)]">
                  {t("signIn.signedInAs", { name: user.name || user.contact })}
                </p>
                <p className="text-sm text-[var(--color-muted)]">{doneText ?? t(saved ? "signIn.doneSaved" : "signIn.doneNotSaved")}</p>
                <Button type="button" size="lg" className="text-base" onClick={() => onOpenChange(false)}>
                  {t("signIn.done")}
                </Button>
              </div>
            )}

            {step !== "done" && (
              <Button type="button" variant="outline" className="min-h-[44px] w-full text-sm" onClick={() => onOpenChange(false)}>
                {t("signIn.guest")}
              </Button>
            )}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
