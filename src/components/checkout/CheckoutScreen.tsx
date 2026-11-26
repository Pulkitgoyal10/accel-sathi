"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { CART_KEY } from "@/components/cart/useCart";
import { PriceHeld } from "@/components/offers/PriceHeld";
import { useLocale } from "@/context/LocaleContext";
import { announceAccountChange, fetchMe } from "@/lib/accountClient";
import { currentCartProfile } from "@/lib/cartClient";
import { AREA_PATTERN, checkoutReviewResponseSchema, INSTALL_CITIES, type CheckoutReview } from "@/lib/checkoutContract";
import { postOrder } from "@/lib/orderKey";

const SignInSheet = dynamic(() => import("@/components/account/SignInSheet").then((m) => m.SignInSheet), { ssr: false });

const inr = new Intl.NumberFormat("en-IN");
const money = (n: number) => `₹${inr.format(n)}`;
const METHODS = ["upi_qr", "upi_id", "autopay"] as const;
const PURPOSES = ["advisor", "kyc", "order_tracking"] as const;
const field = "w-full min-h-[48px] rounded-xl border border-[var(--color-border)] bg-white px-3.5 text-base text-[var(--color-ink)]";
const choice = "flex min-h-[44px] items-center gap-3 rounded-xl border border-[var(--color-border)] px-3 text-sm";

type State = { status: "loading" } | { status: "signed_out" } | { status: "error" } | { status: "ready"; review: CheckoutReview };

const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });

export function CheckoutScreen() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const client = useQueryClient();
  const [state, setState] = useState<State>({ status: "loading" });
  const [otpMode, setOtpMode] = useState<"demo" | "live">("live");
  const [signInOpen, setSignInOpen] = useState(false);
  const [signInUsed, setSignInUsed] = useState(false);
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  const [method, setMethod] = useState<(typeof METHODS)[number]>("upi_qr");
  const [consents, setConsents] = useState<Record<string, boolean>>({});
  const [placing, setPlacing] = useState(false);
  const [problem, setProblem] = useState<"missing" | "badArea" | "stale" | "failed" | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await post("/api/checkout/review", { profile: currentCartProfile() });
      if (res.status === 401) {
        const me = await fetchMe();
        if (me) setOtpMode(me.otpMode);
        setState({ status: "signed_out" });
        // Signing in is the next step, so the sheet opens by itself. It can be closed.
        setSignInUsed(true);
        setSignInOpen(true);
        return;
      }
      const parsed = checkoutReviewResponseSchema.safeParse(await res.json());
      setState(parsed.success ? { status: "ready", review: parsed.data } : { status: "error" });
    } catch {
      setState({ status: "error" });
    }
  }, []);

  useEffect(() => void load(), [load]);

  const review = state.status === "ready" ? state.review : null;
  const priced = review?.cart.priced ?? null;
  const ready = !!review?.quoteToken && !!priced && priced.lines.length > 0;

  async function placeOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || placing) return;
    if (!city || !area.trim() || !PURPOSES.every((p) => consents[p])) return setProblem("missing");
    if (!AREA_PATTERN.test(area.trim())) return setProblem("badArea");
    setProblem(null);
    setPlacing(true);
    try {
      const consentRes = await post("/api/consent", { purposes: [...PURPOSES], checkboxes: consents, language: locale });
      const consent = (await consentRes.json()) as { consentToken?: string };
      if (!consentRes.ok || !consent.consentToken) throw new Error("consent");
      const { res, json } = await postOrder<{ ok?: boolean; payUrl?: string; code?: string }>({
        consentToken: consent.consentToken,
        quoteToken: review!.quoteToken,
        yearly: billing === "yearly",
        paymentMethod: method,
        install: { city, area: area.trim() },
        segment: currentCartProfile()?.segment,
      });
      if (res.ok && json.payUrl) {
        router.push(json.payUrl);
        return; // The button stays busy while the next page loads.
      }
      if (json.code === "QUOTE_STALE" || json.code === "QUOTE_INVALID_OR_EXPIRED") {
        setProblem("stale");
        await load();
      } else if (res.status === 401) {
        await load();
      } else setProblem("failed");
    } catch {
      setProblem("failed");
    }
    setPlacing(false);
  }

  const header = (
    <header className="space-y-2">
      <h1 className="text-2xl font-extrabold text-[var(--color-ink)] sm:text-3xl">{t("checkout.title")}</h1>
      <Pill variant="simulated">{t("products.demoData")}</Pill>
    </header>
  );
  const shell = (children: React.ReactNode) => (
    <div className="container max-w-2xl space-y-4 py-5 pb-10">
      {header}
      {children}
      {signInUsed && (
        <SignInSheet
          open={signInOpen}
          onOpenChange={setSignInOpen}
          otpMode={otpMode}
          doneText={t("checkout.signedInDone")}
          onSignedIn={async () => {
            announceAccountChange();
            await client.resetQueries({ queryKey: CART_KEY });
            await load();
            return false;
          }}
        />
      )}
    </div>
  );

  if (state.status === "loading") {
    return shell(
      <div aria-busy="true" className="space-y-3">
        <span role="status" className="sr-only">
          {t("checkout.loading")}
        </span>
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }
  if (state.status === "error") {
    return shell(
      <ErrorState
        title={t("checkout.failed")}
        retryLabel={t("general.try_again")}
        onRetry={() => {
          setState({ status: "loading" });
          void load();
        }}
      />
    );
  }
  if (state.status === "signed_out") {
    return shell(
      <Card className="space-y-3" data-testid="checkout-signed-out">
        <h2 className="text-lg font-bold">{t("checkout.signInTitle")}</h2>
        <p className="text-sm text-[var(--color-muted)]">{t("checkout.signInText")}</p>
        <Button
          type="button"
          size="lg"
          className="w-full text-base"
          onClick={() => {
            setSignInUsed(true);
            setSignInOpen(true);
          }}
        >
          {t("checkout.signIn")}
        </Button>
        <Button asChild variant="outline" className="min-h-[44px] w-full text-sm">
          <Link href="/journey">{t("checkout.asGuest")}</Link>
        </Button>
      </Card>
    );
  }
  if (!ready || !priced) {
    return shell(
      <Card className="space-y-3 text-center" data-testid="checkout-empty">
        <p className="text-sm">{t("checkout.empty")}</p>
        <Button asChild variant="outline" className="min-h-[44px] text-sm">
          <Link href="/cart">{t("checkout.editCart")}</Link>
        </Button>
      </Card>
    );
  }

  const profile = currentCartProfile();
  const recurring = billing === "yearly" ? priced.yearlyPlan.annualTotalInr : priced.monthlyTotalInr;

  return shell(
    <form onSubmit={placeOrder} className="space-y-4" noValidate>
      <Card className="space-y-2" data-testid="checkout-review">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{t("checkout.review")}</h2>
          <Link href="/cart" className="inline-flex min-h-[44px] items-center text-sm font-bold text-[#B30022] underline">
            {t("checkout.editCart")}
          </Link>
        </div>
        <ul className="divide-y divide-[var(--color-border)]">
          {priced.lines.map((l) => (
            <li key={l.productId} className="flex justify-between gap-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="font-semibold">{l.productName}</span>
                <span className="block text-xs text-[var(--color-muted)]">
                  {t("cart.quantity", { qty: l.quantity, price: money(l.unitPriceInr) })}
                  {l.addedFor ? ` · ${t("cart.addedBecause", { product: l.addedFor.productName })} (R_DEP)` : ""}
                </span>
              </span>
              <span className="shrink-0 font-semibold">
                {money(l.totalMonthlyInr)}
                {t("general.per_month")}
              </span>
            </li>
          ))}
        </ul>
        {priced.held.length > 0 && (
          <p className="text-xs text-[var(--color-warning)]">
            {priced.held.map((h) => h.productName).join(", ")}: {t("cart.held")}
          </p>
        )}
      </Card>

      <Card className="space-y-1">
        <h2 className="text-lg font-bold">{t("checkout.business")}</h2>
        <p className="text-sm">
          {t("checkout.businessLine", { employees: profile?.employeeCount ?? 1, sites: profile?.numSites ?? 1 })} ·{" "}
          {profile?.hasGstin ? t("checkout.hasGstin", { status: profile.gstinStatus ?? "" }) : t("checkout.noGstin")}
        </p>
        {review!.gstinMasked && <p className="text-sm text-[var(--color-muted)]">{t("checkout.gstinMasked", { masked: review!.gstinMasked })}</p>}
        {!profile && (
          <p className="text-xs text-[var(--color-muted)]">
            {t("cart.basisDefault")}{" "}
            <Link href="/journey" className="inline-flex min-h-[44px] items-center font-bold text-[#B30022] underline">
              {t("cart.basisAnswer")}
            </Link>
          </p>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-bold">{t("checkout.install")}</h2>
        <p className="text-xs text-[var(--color-muted)]">{t("checkout.installNote")}</p>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {t("checkout.city")}
          <select className={field} value={city} onChange={(e) => setCity(e.target.value)} data-testid="install-city">
            <option value="">{t("checkout.chooseCity")}</option>
            {INSTALL_CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {t("checkout.area")}
          <input className={field} value={area} onChange={(e) => setArea(e.target.value)} maxLength={60} autoComplete="off" placeholder={t("checkout.areaHint")} data-testid="install-area" />
        </label>
      </Card>

      <Card className="space-y-2">
        <fieldset className="space-y-2">
          <legend className="text-lg font-bold">{t("checkout.payment")}</legend>
          <Pill variant="simulated">{t("checkout.simulated")}</Pill>
          <p className="text-xs text-[var(--color-muted)]">{t("checkout.paymentNote")}</p>
          {METHODS.map((m) => (
            <label key={m} className={choice}>
              <input type="radio" name="method" className="h-5 w-5 accent-[var(--color-brand)]" checked={method === m} onChange={() => setMethod(m)} />
              {t(`checkout.method_${m}`)}
            </label>
          ))}
        </fieldset>
      </Card>

      <Card className="space-y-2">
        <fieldset className="space-y-2">
          <legend className="text-lg font-bold">{t("checkout.consent")}</legend>
          {PURPOSES.map((p) => (
            <label key={p} className="flex min-h-[44px] items-start gap-3 text-sm leading-relaxed">
              <input
                type="checkbox"
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-brand)]"
                checked={consents[p] ?? false}
                onChange={(e) => setConsents((c) => ({ ...c, [p]: e.target.checked }))}
                data-testid={`consent-${p}`}
              />
              <span>{t(`checkout.consent_${p}`)}</span>
            </label>
          ))}
        </fieldset>
      </Card>

      <Card className="space-y-3">
        <div role="group" aria-label={t("cart.billing")} className="grid grid-cols-2 gap-2">
          {(["monthly", "yearly"] as const).map((b) => (
            <button
              key={b}
              type="button"
              aria-pressed={billing === b}
              onClick={() => setBilling(b)}
              className={`min-h-[44px] rounded-xl border text-sm font-semibold ${billing === b ? "border-[var(--color-brand)] bg-[var(--color-brand-tint)] text-[#9B001D]" : "border-[var(--color-border)]"}`}
              data-testid={`billing-${b}`}
            >
              {t(b === "monthly" ? "cart.monthly" : "cart.yearly")}
            </button>
          ))}
        </div>
        <p className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-sm font-semibold">{t("checkout.firstPayment", { period: t(billing === "yearly" ? "checkout.periodYear" : "checkout.periodMonth") })}</span>
          <strong className="text-2xl" data-testid="checkout-total">
            {money(recurring + priced.oneTimeSetupInr)}
          </strong>
        </p>
        <p className="text-xs text-[var(--color-muted)]">
          {t("cart.term", { n: priced.contractMonths })} · {t("cart.gst")}
          {billing === "yearly" ? ` · ${t("cart.yearlyToConfirm")}` : ""}
        </p>
        <PriceHeld quoteToken={review!.quoteToken ?? undefined} />
        {problem && (
          <p role="alert" className="text-sm font-semibold text-[var(--color-danger)]" data-testid="checkout-problem">
            {t(`checkout.${problem}`)}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full text-base" loading={placing} disabled={placing} data-testid="place-order">
          {t(placing ? "checkout.placing" : "checkout.placeOrder")}
        </Button>
      </Card>
    </form>
  );
}
