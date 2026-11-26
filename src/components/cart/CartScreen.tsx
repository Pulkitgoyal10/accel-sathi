"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, Link2, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { unitKey } from "@/components/products/labels";
import { useLocale } from "@/context/LocaleContext";
import { MAX_PICKS } from "@/domain/listing";
import { announceAccountChange, fetchMe } from "@/lib/accountClient";
import { currentCartProfile } from "@/lib/cartClient";
import { OfferStrip } from "@/components/offers/OfferStrip";
import type { CartData } from "@/lib/cartContract";
import { useCart } from "./useCart";

const SignInSheet = dynamic(() => import("@/components/account/SignInSheet").then((m) => m.SignInSheet), { ssr: false });

const inr = new Intl.NumberFormat("en-IN");
const money = (n: number) => `₹${inr.format(n)}`;
const textButton =
  "inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-[var(--color-muted)] underline-offset-2 hover:underline";

export interface PopularProduct {
  productId: string;
  productName: string;
  unit: string;
  unitPriceInr: number;
}

interface CartScreenProps {
  popular: PopularProduct[];
  /** False when there are no order counts, so the list must not be called popular. */
  popularIsCounted: boolean;
}

type Billing = "monthly" | "yearly";
type Priced = NonNullable<CartData["priced"]>;

function RuleLink({ id }: { id: string }) {
  return (
    <Link href={`/trust#rule-${id}`} className="inline-flex min-h-[44px] items-center px-1 font-mono text-xs font-bold text-[#B30022] underline underline-offset-4">
      {id}
    </Link>
  );
}

function ProductName({ id, name }: { id: string; name: string }) {
  return (
    <Link href={`/products/${id}`} className="inline-flex min-h-[44px] items-center text-sm font-bold text-[var(--color-ink)] underline-offset-2 hover:underline">
      {name}
    </Link>
  );
}

export function CartScreen({ popular, popularIsCounted }: CartScreenProps) {
  const { t } = useLocale();
  const router = useRouter();
  const { cart, items, failed, retry, pending, change } = useCart();
  const [billing, setBilling] = useState<Billing>("monthly");
  const [otpMode, setOtpMode] = useState<"demo" | "live">("live");
  const [signInOpen, setSignInOpen] = useState(false);
  const [signInUsed, setSignInUsed] = useState(false);
  /** What the visitor asked to save for later before signing in. */
  const [toSave, setToSave] = useState<{ productId: string; productName: string } | null>(null);
  const signedIn = cart?.account.signedIn === true;
  const canSave = cart?.account.canSaveForLater === true;

  useEffect(() => {
    void fetchMe().then((m) => m && setOtpMode(m.otpMode));
  }, []);

  // Saves it once sign-in has made the account cart available.
  useEffect(() => {
    if (!toSave || !canSave || !items.includes(toSave.productId)) return;
    setToSave(null);
    change({ op: "save_for_later", ...toSave });
  }, [toSave, canSave, items, change]);

  function saveForLater(productId: string, productName: string) {
    if (canSave) return change({ op: "save_for_later", productId, productName });
    setToSave({ productId, productName });
    setSignInUsed(true);
    setSignInOpen(true);
  }

  const header = (
    <header className="space-y-2">
      <h1 className="text-2xl font-extrabold text-[var(--color-ink)] sm:text-3xl">{t("cart.title")}</h1>
      <div className="flex flex-wrap items-center gap-2">
        <Pill variant="simulated">{t("products.demoData")}</Pill>
        <span className="text-xs text-[var(--color-muted)]">{t("cart.priceSource")}</span>
      </div>
    </header>
  );

  if (failed) {
    return (
      <div className="container max-w-3xl space-y-4 py-5">
        {header}
        <ErrorState title={t("cart.errorTitle")} message={t("cart.errorText")} retryLabel={t("general.try_again")} onRetry={retry} />
      </div>
    );
  }
  if (!cart) {
    return (
      <div className="container max-w-3xl space-y-4 py-5" aria-busy="true" data-testid="cart-loading">
        {header}
        <span className="sr-only" role="status">
          {t("cart.loading")}
        </span>
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  const priced = cart.priced;
  // A line the visitor just removed leaves at once; its totals follow when the server answers.
  const shown = <T extends { productId: string; addedFor?: { productId: string } | null }>(list: T[]) =>
    list.filter((l) => items.includes(l.addedFor?.productId ?? l.productId));
  const lines = priced ? shown(priced.lines) : [];
  const held = priced ? shown(priced.held) : [];
  const canCheckout = !pending && lines.length > 0;
  const checkout = () => router.push("/checkout");

  const checkoutButton = (testId: string) => (
    <Button type="button" size="lg" className="w-full text-base" disabled={!canCheckout} onClick={checkout} data-testid={testId}>
      {t("cart.checkout")}
    </Button>
  );

  const rowActions = (productId: string, productName: string) => (
    <div className="flex flex-wrap gap-x-4">
      <button type="button" className={textButton} onClick={() => saveForLater(productId, productName)} disabled={signedIn && !canSave}>
        <Bookmark className="h-4 w-4" aria-hidden="true" />
        {t("cart.saveForLater")}
        <span className="sr-only"> {productName}</span>
      </button>
      <button type="button" className={textButton} onClick={() => change({ op: "remove", productId, productName })}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        {t("cart.remove")}
        <span className="sr-only"> {productName}</span>
      </button>
    </div>
  );

  const empty = items.length === 0;

  return (
    <div className={`container max-w-3xl space-y-4 py-5 ${empty ? "pb-10" : "pb-40 sm:pb-10"}`}>
      {header}

      {!empty && (
        <p className="rounded-xl border border-[var(--color-border)] bg-white p-3 text-sm text-[var(--color-muted)]" data-testid="cart-basis">
          {t(cart.basis === "profile" ? "cart.basisProfile" : "cart.basisDefault")}{" "}
          {cart.basis === "default" && (
            <Link href="/journey" className="inline-flex min-h-[44px] items-center font-bold text-[#B30022] underline">
              {t("cart.basisAnswer")}
            </Link>
          )}
        </p>
      )}

      {signedIn && !canSave && (
        <p role="status" className="rounded-xl border border-[var(--color-warning)] bg-[#FEF3C7] p-3 text-sm text-[var(--color-ink)]">
          {t("cart.savingOff")}{" "}
          <Link href="/account/privacy" className="inline-flex min-h-[44px] items-center font-bold underline">
            {t("account.privacyLink")}
          </Link>
        </p>
      )}

      {empty ? (
        <>
          <Card className="space-y-3 text-center" data-testid="cart-empty">
            <p className="text-base font-bold text-[var(--color-ink)]">{t("cart.emptyTitle")}</p>
            <p className="text-sm text-[var(--color-muted)]">{t("cart.emptyText")}</p>
            <Button asChild variant="outline" className="min-h-[44px] text-sm">
              <Link href="/products">{t("cart.browse")}</Link>
            </Button>
          </Card>
          {popular.length > 0 && (
            <section className="space-y-2" aria-labelledby="popular-title" data-testid="cart-popular">
              <h2 id="popular-title" className="text-lg font-bold">
                {t(popularIsCounted ? "cart.popular" : "cart.startWith")}
              </h2>
              <p className="text-xs text-[var(--color-muted)]">{t(popularIsCounted ? "cart.popularNote" : "cart.startWithNote")}</p>
              <ul className="grid gap-3 sm:grid-cols-2">
                {popular.map((p) => (
                  <li key={p.productId}>
                    <Card padding="sm" className="flex h-full flex-col gap-2">
                      <ProductName id={p.productId} name={p.productName} />
                      <p className="text-sm">
                        <strong>{money(p.unitPriceInr)}</strong>
                        {t("general.per_month")} · {t(unitKey(p.unit))}
                      </p>
                      <Button type="button" variant="outline" className="mt-auto min-h-[44px] w-full text-sm" onClick={() => change({ op: "add", productId: p.productId, productName: p.productName })}>
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        {t("products.add")}
                        <span className="sr-only"> {p.productName}</span>
                      </Button>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <>
          {!pending && <OfferStrip productIds={items} profile={currentCartProfile()} />}

          <ul className="space-y-3" data-testid="cart-lines">
            {lines.map((l) => (
              <li key={l.productId} data-testid="cart-line" data-product-id={l.productId}>
                <Card padding="sm" className="space-y-1">
                  <div className="flex items-start justify-between gap-3">
                    <ProductName id={l.productId} name={l.productName} />
                    <p className="shrink-0 pt-2.5 text-right text-sm">
                      <strong data-testid="line-monthly">{money(l.totalMonthlyInr)}</strong>
                      <span className="text-xs text-[var(--color-muted)]">{t("general.per_month")}</span>
                    </p>
                  </div>
                  <p className="text-xs text-[var(--color-muted)]">
                    {t("cart.quantity", { qty: l.quantity, price: money(l.unitPriceInr) })} · {t(unitKey(l.unit))}
                  </p>
                  {l.oneTimeSetupInr > 0 && <p className="text-xs text-[var(--color-muted)]">{t("cart.lineSetup", { amount: money(l.oneTimeSetupInr) })}</p>}
                  {l.offer && (
                    <p className="flex flex-wrap items-center gap-1 text-xs font-semibold text-[var(--color-success)]" data-testid="line-offer">
                      {t("offers.lineWaived", { amount: money(l.offer.waivedSetupInr) })} ({t("offers.demo")} ·{" "}
                      <RuleLink id={l.offer.ruleId} />)
                    </p>
                  )}
                  {l.addedFor ? (
                    <p className="flex flex-wrap items-center gap-1" data-testid="dependency-note">
                      <Badge variant="neutral">
                        <Link2 className="h-3 w-3" aria-hidden="true" />
                        {t("cart.addedBecause", { product: l.addedFor.productName })}
                      </Badge>
                      <RuleLink id="R_DEP" />
                    </p>
                  ) : (
                    rowActions(l.productId, l.productName)
                  )}
                </Card>
              </li>
            ))}
            {held.map((h) => (
              <li key={h.productId} data-testid="cart-held" data-product-id={h.productId}>
                <Card padding="sm" className="space-y-1 border-[var(--color-warning)]">
                  <ProductName id={h.productId} name={h.productName} />
                  <p className="text-sm font-semibold text-[var(--color-warning)]">{t("cart.held")}</p>
                  <ul>
                    {h.reasons.map((r) => (
                      <li key={r.ruleId} className="text-xs text-[var(--color-muted)]">
                        {/* The rule registry is written in English. */}
                        <span lang="en">{r.message}</span> <RuleLink id={r.ruleId} />
                      </li>
                    ))}
                  </ul>
                  {rowActions(h.productId, h.productName)}
                </Card>
              </li>
            ))}
          </ul>

          {priced && priced.addons.length > 0 && <Addons priced={priced} disabled={pending || items.length >= MAX_PICKS} onAdd={(a) => change({ op: "add", ...a })} />}

          <Card className="space-y-3" data-testid="cart-summary">
            <div role="group" aria-label={t("cart.billing")} className="grid grid-cols-2 gap-2">
              {(["monthly", "yearly"] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  aria-pressed={billing === b}
                  onClick={() => setBilling(b)}
                  className={`min-h-[44px] rounded-xl border text-sm font-semibold ${billing === b ? "border-[var(--color-brand)] bg-[var(--color-brand-tint)] text-[#9B001D]" : "border-[var(--color-border)] text-[var(--color-ink)]"}`}
                  data-testid={`billing-${b}`}
                >
                  {t(b === "monthly" ? "cart.monthly" : "cart.yearly")}
                </button>
              ))}
            </div>
            <div aria-live="polite">
              {pending || !priced ? (
                <p className="text-sm text-[var(--color-muted)]" data-testid="cart-updating">
                  {t("cart.updating")}
                </p>
              ) : (
                <Totals priced={priced} billing={billing} />
              )}
            </div>
            <div className="hidden sm:block">{checkoutButton("checkout-inline")}</div>
            <p className="text-xs text-[var(--color-muted)]">{t("cart.checkoutNote")}</p>
          </Card>

          <div
            className="fixed inset-x-0 bottom-0 z-40 space-y-1 border-t border-[var(--color-border)] bg-white px-4 pt-2 shadow-lg sm:hidden"
            style={{ bottom: "var(--tabbar-h)", paddingBottom: "max(0.5rem, calc(env(safe-area-inset-bottom) + 0.5rem - var(--tabbar-h)))" }}
            data-testid="sticky-bar"
          >
            {checkoutButton("checkout-sticky")}
          </div>
        </>
      )}

      {cart.saved.length > 0 && (
        <section className="space-y-2" aria-labelledby="saved-title" data-testid="cart-saved">
          <h2 id="saved-title" className="text-lg font-bold">
            {t("cart.savedTitle")}
          </h2>
          <ul className="space-y-2">
            {cart.saved.map((s) => (
              <li key={s.productId}>
                <Card padding="sm" className="space-y-1">
                  <ProductName id={s.productId} name={s.productName} />
                  <div className="flex flex-wrap gap-x-4">
                    <button type="button" className={textButton} onClick={() => change({ op: "move_to_cart", ...s })}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      {t("cart.moveToCart")}
                      <span className="sr-only"> {s.productName}</span>
                    </button>
                    <button type="button" className={textButton} onClick={() => change({ op: "remove", ...s })}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {t("cart.remove")}
                      <span className="sr-only"> {s.productName}</span>
                    </button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      {signInUsed && (
        <SignInSheet
          open={signInOpen}
          onOpenChange={(open) => {
            setSignInOpen(open);
            if (!open && !signedIn) setToSave(null);
          }}
          otpMode={otpMode}
          doneText={t("cart.signedInDone")}
          onSignedIn={async () => {
            announceAccountChange();
            return false;
          }}
        />
      )}
    </div>
  );
}

function Totals({ priced, billing }: { priced: Priced; billing: Billing }) {
  const { t } = useLocale();
  const { yearlyPlan } = priced;
  const yearly = billing === "yearly";
  return (
    <div className="space-y-1">
      <p className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">{t(yearly ? "cart.yearlyTotal" : "cart.monthlyTotal")}</span>
        <span>
          <strong className="text-2xl" data-testid="cart-total">
            {money(yearly ? yearlyPlan.annualTotalInr : priced.monthlyTotalInr)}
          </strong>
          <span className="text-sm">{t(yearly ? "cart.perYear" : "general.per_month")}</span>
        </span>
      </p>
      {yearly && <p className="text-sm text-[var(--color-muted)]">{t("cart.monthlyEquivalent", { amount: money(yearlyPlan.monthlyEquivalentInr) })}</p>}
      {yearlyPlan.annualSavingsInr > 0 && (
        <p className="text-sm font-semibold text-[var(--color-success)]" data-testid="cart-saving">
          {t(yearly ? "cart.youSave" : "cart.yearlyWouldSave", { amount: money(yearlyPlan.annualSavingsInr), percent: yearlyPlan.discountPercent })}
        </p>
      )}
      <p className="text-xs text-[var(--color-muted)]">{t("cart.yearlyToConfirm")}</p>
      <p className="text-sm" data-testid="cart-setup">
        {priced.oneTimeSetupInr > 0 ? t("cart.setupTotal", { amount: money(priced.oneTimeSetupInr) }) : t("pdp.noSetupFee")}
      </p>
      <p className="text-xs text-[var(--color-muted)]">
        {t("cart.term", { n: priced.contractMonths })} · {t("cart.gst")}
      </p>
    </div>
  );
}

function Addons({ priced, disabled, onAdd }: { priced: Priced; disabled: boolean; onAdd: (a: { productId: string; productName: string }) => void }) {
  const { t } = useLocale();
  return (
    <section className="space-y-2" aria-labelledby="addons-title" data-testid="cart-addons">
      <h2 id="addons-title" className="text-lg font-bold">
        {t("cart.addons")}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {priced.addons.map((a) => (
          <li key={a.productId} data-testid="cart-addon" data-product-id={a.productId}>
            <Card padding="sm" className="flex h-full flex-col gap-1.5">
              <ProductName id={a.productId} name={a.productName} />
              <p className="text-sm">
                <strong>+{money(a.addedMonthlyInr)}</strong>
                {t("general.per_month")}
                <span className="text-xs text-[var(--color-muted)]">
                  {" "}
                  · {t("cart.quantity", { qty: a.quantity, price: money(a.unitPriceInr) })} · {t(unitKey(a.unit))}
                </span>
              </p>
              {a.addedSetupInr > 0 && <p className="text-xs text-[var(--color-muted)]">{t("cart.lineSetup", { amount: money(a.addedSetupInr) })}</p>}
              {a.alsoAdds && (
                <p className="rounded-lg bg-[#FEF3C7] p-2 text-xs text-[var(--color-warning)]" data-testid="addon-also-adds">
                  {t("cart.alsoAdds", { name: a.alsoAdds.productName, price: money(a.alsoAdds.monthlyInr) })}
                </p>
              )}
              {a.contractMonthsAfter !== a.contractMonthsNow && (
                <p className="text-xs text-[var(--color-warning)]">{t("cart.termChanges", { from: a.contractMonthsNow, to: a.contractMonthsAfter })}</p>
              )}
              <Button type="button" variant="outline" className="mt-auto min-h-[44px] w-full text-sm" disabled={disabled} onClick={() => onAdd({ productId: a.productId, productName: a.productName })}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t("products.add")}
                <span className="sr-only"> {a.productName}</span>
              </Button>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
