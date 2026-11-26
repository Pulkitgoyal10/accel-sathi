"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { useLocale } from "@/context/LocaleContext";
import { intentResponseSchema, type IntentView } from "@/lib/paymentContract";

const inr = new Intl.NumberFormat("en-IN");
const money = (paise: number) => `₹${inr.format(paise / 100)}`;
const METHODS = ["upi_qr", "upi_id", "autopay"] as const;
type Method = (typeof METHODS)[number];
const OUTCOMES = ["success", "failure", "slow", "double"] as const;
type Outcome = (typeof OUTCOMES)[number];
const UPI_ID = /^[a-z0-9._-]{2,40}@[a-z]{2,20}$/i;

type State = { status: "loading" | "signed_out" | "not_found" | "error" } | { status: "ready"; intent: IntentView };

/**
 * Test mode. The QR deliberately holds plain words and not a upi:// link, so no payment app can act
 * on it, and the UPI ID typed here never leaves this page.
 */
export function PayScreen({ intentId }: { intentId: string }) {
  const { t } = useLocale();
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "loading" });
  const [method, setMethod] = useState<Method>("upi_qr");
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  const [upiId, setUpiId] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState<Outcome | null>(null);
  const [problem, setProblem] = useState<"badUpi" | "failed" | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/payments/intent/${encodeURIComponent(intentId)}`, { cache: "no-store" });
      if (res.status === 401) return setState({ status: "signed_out" });
      if (res.status === 404) return setState({ status: "not_found" });
      const parsed = intentResponseSchema.safeParse(await res.json());
      if (!parsed.success) return setState({ status: "error" });
      if (parsed.data.orderStatus !== "PENDING") return router.replace(`/order/${parsed.data.orderId}`);
      setState({ status: "ready", intent: parsed.data });
      setBilling(parsed.data.billing);
      if (parsed.data.method !== "card_test") setMethod(parsed.data.method);
    } catch {
      setState({ status: "error" });
    }
  }, [intentId, router]);

  useEffect(() => void load(), [load]);

  const intent = state.status === "ready" ? state.intent : null;
  const amount = intent ? (billing === "yearly" ? intent.yearlyPaise : intent.monthlyPaise) : 0;

  useEffect(() => {
    if (!intent || method !== "upi_qr") return;
    let live = true;
    const words = `ACCEL SATHI TEST PAYMENT - NOT REAL. Order ${intent.orderId}. Amount Rs ${amount / 100}.`;
    import("qrcode")
      .then((mod) => (mod.default ?? mod).toDataURL(words, { margin: 1, width: 220 }))
      .then((url) => live && setQr(url))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [intent, method, amount]);

  async function pay(outcome: Outcome) {
    if (!intent || busy) return;
    if (method === "upi_id" && !UPI_ID.test(upiId.trim())) return setProblem("badUpi");
    setProblem(null);
    setBusy(outcome);
    const send = () =>
      fetch(`/api/payments/intent/${encodeURIComponent(intentId)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        // Never the UPI ID: only which way and how often.
        body: JSON.stringify({ outcome, method, billing }),
      });
    try {
      // "Double tap" really sends the request twice at once, as an impatient finger would.
      const [res] = await Promise.all(outcome === "double" ? [send(), send()] : [send()]);
      if (res.ok || res.status === 409) {
        router.push(`/order/${intent.orderId}?confirming=1`);
        return;
      }
      setProblem("failed");
    } catch {
      setProblem("failed");
    }
    setBusy(null);
  }

  const banner = (
    <div role="note" className="flex items-center gap-2 rounded-xl border-2 border-dashed border-[var(--color-warning)] bg-[#FEF3C7] p-3 text-base font-extrabold text-[#7A4E0F]" data-testid="test-mode-banner">
      <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
      {t("pay.testMode")}
    </div>
  );
  const shell = (children: React.ReactNode) => (
    <div className="container max-w-lg space-y-4 py-5 pb-10">
      {banner}
      <h1 className="text-2xl font-extrabold">{t("pay.title")}</h1>
      {children}
    </div>
  );

  if (state.status === "loading") {
    return shell(
      <div aria-busy="true" className="space-y-3">
        <span role="status" className="sr-only">
          {t("pay.loading")}
        </span>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }
  if (state.status === "error") return shell(<ErrorState title={t("pay.error")} retryLabel={t("general.try_again")} onRetry={() => void load()} />);
  if (!intent) {
    return shell(
      <Card className="space-y-3 text-center">
        <p className="text-sm">{t(state.status === "signed_out" ? "order.signIn" : "order.notFound")}</p>
        <Button asChild variant="outline" className="min-h-[44px] text-sm">
          <Link href="/account">{t("tabbar.account")}</Link>
        </Button>
      </Card>
    );
  }

  return shell(
    <>
      <Card className="space-y-1">
        <p className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-sm font-semibold">{t("order.title", { id: intent.orderId })}</span>
          <strong className="text-3xl" data-testid="pay-amount">
            {money(amount)}
          </strong>
        </p>
        <label className="flex min-h-[44px] items-center gap-3 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-[var(--color-brand)]" checked={billing === "yearly"} onChange={(e) => setBilling(e.target.checked ? "yearly" : "monthly")} data-testid="pay-yearly" />
          <span>{t("pay.yearly", { percent: intent.discountPercent, amount: `₹${inr.format(intent.yearlySavingsInr)}` })}</span>
        </label>
        <p className="text-xs text-[var(--color-muted)]">{t("cart.yearlyToConfirm")}</p>
      </Card>

      <Card className="space-y-3">
        <div role="group" aria-label={t("checkout.payment")} className="grid grid-cols-3 gap-2">
          {METHODS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={method === m}
              onClick={() => {
                setMethod(m);
                setProblem(null);
              }}
              className={`min-h-[44px] rounded-xl border px-1 text-xs font-semibold ${method === m ? "border-[var(--color-brand)] bg-[var(--color-brand-tint)] text-[#9B001D]" : "border-[var(--color-border)]"}`}
              data-testid={`method-${m}`}
            >
              {t(`pay.tab_${m}`)}
            </button>
          ))}
        </div>
        <Pill variant="simulated">{t("checkout.simulated")}</Pill>
        {method === "upi_qr" && (
          <div className="flex flex-col items-center gap-2">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element -- a data: URL made in the browser
              <img src={qr} alt={t("pay.qrAlt")} width={220} height={220} data-testid="upi-qr" />
            ) : (
              <Skeleton className="h-[220px] w-[220px]" />
            )}
            <p className="text-center text-xs text-[var(--color-muted)]">{t("pay.qrNote")}</p>
          </div>
        )}
        {method === "upi_id" && (
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {t("pay.upiId")}
            <input className="min-h-[48px] w-full rounded-xl border border-[var(--color-border)] bg-white px-3.5 text-base" value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="ramesh@upi" inputMode="email" autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={64} />
            <span className="text-xs font-normal text-[var(--color-muted)]">{t("pay.upiNote")}</span>
          </label>
        )}
        {method === "autopay" && <p className="text-sm">{t("pay.autopayNote", { amount: money(amount) })}</p>}
      </Card>

      <Card className="space-y-2">
        <h2 className="text-lg font-bold">{t("pay.outcomeTitle")}</h2>
        <p className="text-xs text-[var(--color-muted)]">{t("pay.outcomeNote")}</p>
        <div className="grid grid-cols-2 gap-2">
          {OUTCOMES.map((o) => (
            <Button key={o} type="button" variant={o === "success" ? "primary" : "outline"} className="min-h-[48px] text-sm" loading={busy === o} disabled={busy !== null} onClick={() => void pay(o)} data-testid={`outcome-${o}`}>
              {t(`pay.outcome_${o}`)}
            </Button>
          ))}
        </div>
        {problem && (
          <p role="alert" className="text-sm font-semibold text-[var(--color-danger)]">
            {t(`pay.${problem}`)}
          </p>
        )}
      </Card>
    </>
  );
}
