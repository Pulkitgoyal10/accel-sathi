"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { useLocale } from "@/context/LocaleContext";
import type { TranslationKey } from "@/lib/i18n";
import { orderListResponseSchema, type OrderList as Data } from "@/lib/paymentContract";

const inr = new Intl.NumberFormat("en-IN");

const CHIP: Record<string, string> = {
  PENDING: "bg-[#FEF3C7] text-[#7A4E0F]",
  CANCELLED: "bg-[#FDECEA] text-[var(--color-danger)]",
  LIVE: "bg-[#E6F4EF] text-[#0d6347]",
  PAID: "bg-[#E6F4EF] text-[#0d6347]",
};

type State = { status: "loading" | "signed_out" | "error" } | { status: "ready"; orders: Data["orders"] };

export function OrderList() {
  const { t } = useLocale();
  const [state, setState] = useState<State>({ status: "loading" });

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/account/orders", { cache: "no-store" });
      if (res.status === 401) return setState({ status: "signed_out" });
      const parsed = orderListResponseSchema.safeParse(await res.json());
      setState(parsed.success ? { status: "ready", orders: parsed.data.orders } : { status: "error" });
    } catch {
      setState({ status: "error" });
    }
  }, []);

  useEffect(() => void load(), [load]);

  return (
    <div className="container max-w-2xl space-y-4 py-5 pb-10">
      <h1 className="text-2xl font-extrabold">{t("account.ordersTitle")}</h1>
      {state.status === "loading" && (
        <div aria-busy="true" className="space-y-3">
          <span role="status" className="sr-only">
            {t("order.loading")}
          </span>
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}
      {state.status === "error" && <ErrorState title={t("order.error")} retryLabel={t("general.try_again")} onRetry={() => void load()} />}
      {(state.status === "signed_out" || (state.status === "ready" && state.orders.length === 0)) && (
        <Card className="space-y-3 text-center" data-testid="orders-empty">
          <p className="text-sm">{t(state.status === "signed_out" ? "order.signInList" : "order.none")}</p>
          <Button asChild variant="outline" className="min-h-[44px] text-sm">
            <Link href={state.status === "signed_out" ? "/account" : "/products"}>{t(state.status === "signed_out" ? "tabbar.account" : "cart.browse")}</Link>
          </Button>
        </Card>
      )}
      {state.status === "ready" && (
        <ul className="space-y-3">
          {state.orders.map((o) => (
            <li key={o.id} data-testid="order-row">
              <Link href={`/order/${o.id}`} className="block rounded-[var(--radius-card)] focus-visible:outline-2 focus-visible:outline-[var(--color-brand)]">
                <Card padding="sm" className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold">{o.id}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${CHIP[o.status] ?? "bg-[var(--color-bg)] text-[var(--color-ink)]"}`} data-testid="order-chip">
                      {t(`order.status_${o.status}` as TranslationKey)}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--color-muted)]">{o.items.join(", ")}</p>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-[var(--color-muted)]">{o.placedOn}</span>
                    <strong>₹{inr.format(o.totalInr)}</strong>
                  </div>
                  {o.demo && <Pill variant="simulated">{t("products.demoData")}</Pill>}
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
