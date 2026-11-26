"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { useLocale } from "@/context/LocaleContext";
import type { TranslationKey } from "@/lib/i18n";

const orderSchema = z.object({
  id: z.string(),
  status: z.string(),
  totalInr: z.number().nullable(),
  install: z.object({ city: z.string(), area: z.string() }).nullable(),
  items: z.array(z.object({ productId: z.string(), qty: z.number(), unitInr: z.number().nullable() })),
});
type Order = z.infer<typeof orderSchema>;

const inr = new Intl.NumberFormat("en-IN");
const money = (n: number) => `₹${inr.format(n)}`;

type State = { status: "loading" | "signed_out" | "not_found" | "error" } | { status: "ready"; order: Order };

/** One of this account's orders. The server answers only for the signed-in owner. */
export function OrderView({ id, names }: { id: string; names: Record<string, string> }) {
  const { t } = useLocale();
  const [state, setState] = useState<State>({ status: "loading" });

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/account/orders/${encodeURIComponent(id)}`, { cache: "no-store" });
      if (res.status === 401) return setState({ status: "signed_out" });
      if (res.status === 404) return setState({ status: "not_found" });
      const parsed = orderSchema.safeParse(((await res.json()) as { order?: unknown }).order);
      setState(parsed.success ? { status: "ready", order: parsed.data } : { status: "error" });
    } catch {
      setState({ status: "error" });
    }
  }, [id]);

  useEffect(() => void load(), [load]);

  if (state.status === "loading") {
    return (
      <div className="container max-w-2xl space-y-3 py-5" aria-busy="true">
        <span role="status" className="sr-only">
          {t("order.loading")}
        </span>
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="container max-w-2xl py-5">
        <ErrorState title={t("order.error")} retryLabel={t("general.try_again")} onRetry={() => void load()} />
      </div>
    );
  }
  if (state.status !== "ready") {
    return (
      <div className="container max-w-2xl py-5">
        <Card className="space-y-3 text-center">
          <p className="text-sm">{t(state.status === "signed_out" ? "order.signIn" : "order.notFound")}</p>
          <Button asChild variant="outline" className="min-h-[44px] text-sm">
            <Link href="/account">{t("tabbar.account")}</Link>
          </Button>
        </Card>
      </div>
    );
  }

  const { order } = state;
  return (
    <div className="container max-w-2xl space-y-4 py-5 pb-10">
      <header className="space-y-2">
        <h1 className="break-words text-2xl font-extrabold">{t("order.title", { id: order.id })}</h1>
        <div className="flex flex-wrap gap-2">
          <Pill variant="simulated">{t("products.demoData")}</Pill>
          <span className="rounded-full bg-[var(--color-brand-tint)] px-3 py-1 text-xs font-bold text-[#9B001D]" data-testid="order-status">
            {t(`order.status_${order.status}` as TranslationKey)}
          </span>
        </div>
      </header>
      <Card className="space-y-2">
        <h2 className="text-lg font-bold">{t("order.items")}</h2>
        <ul className="divide-y divide-[var(--color-border)]">
          {order.items.map((i) => (
            <li key={i.productId} className="flex justify-between gap-3 py-2 text-sm">
              <span className="font-semibold">{names[i.productId] ?? i.productId}</span>
              <span className="shrink-0">{i.unitInr === null ? i.qty : t("cart.quantity", { qty: i.qty, price: money(i.unitInr) })}</span>
            </li>
          ))}
        </ul>
        {order.totalInr !== null && (
          <p className="flex justify-between gap-3 pt-1 text-sm">
            <span className="font-semibold">{t("order.firstPayment")}</span>
            <strong className="text-xl" data-testid="order-total">
              {money(order.totalInr)}
            </strong>
          </p>
        )}
        {order.install && <p className="text-sm text-[var(--color-muted)]">{t("order.installAt", { area: order.install.area, city: order.install.city })}</p>}
      </Card>
    </div>
  );
}
