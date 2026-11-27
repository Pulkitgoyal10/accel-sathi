"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { z } from "zod";
import { CART_KEY } from "@/components/cart/useCart";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PushPrompt } from "@/components/notifications/PushPrompt";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { useLocale } from "@/context/LocaleContext";
import type { TranslationKey } from "@/lib/i18n";
import { JOBS_RAN_EVENT } from "@/lib/jobsEvent";
import { openAskSathi } from "@/components/ask/askStore";
import { track } from "@/lib/track";
import { Confetti } from "./Confetti";
import { RouteTracker } from "./RouteTracker";
import { PROGRESS_STEPS, routeStage } from "@/domain/progress";

const responseSchema = z.object({
  order: z.object({
    id: z.string(),
    status: z.string(),
    totalInr: z.number().nullable(),
    cancelReason: z.string().nullable(),
    install: z.object({ city: z.string(), area: z.string() }).nullable(),
    items: z.array(z.object({ productId: z.string(), qty: z.number(), unitInr: z.number().nullable() })),
    timeline: z.array(z.object({ status: z.string(), at: z.string(), by: z.string() })),
  }),
  payUrl: z.string().nullable(),
  verifyUrl: z.string().nullable(),
  milestones: z.array(z.object({ stageId: z.string(), date: z.string() })),
});
type Data = z.infer<typeof responseSchema>;

const inr = new Intl.NumberFormat("en-IN");
const money = (n: number) => `₹${inr.format(n)}`;
const PAID = ["PAID", "CONFIRMED", "INSTALLING", "LIVE"];
export const POLL_MS = 2000;
/** Longer than the slow bank takes. After this the visitor refreshes by hand. */
const MAX_POLLS = 45;

type State = { status: "loading" | "signed_out" | "not_found" | "error" } | { status: "ready"; data: Data };

/** One of this account's orders. The server answers only for the signed-in owner. */
export function OrderView({ id, names }: { id: string; names: Record<string, string> }) {
  const { t, locale } = useLocale();
  const confirming = useSearchParams().get("confirming") === "1";
  const client = useQueryClient();
  const [state, setState] = useState<State>({ status: "loading" });
  const [polls, setPolls] = useState(0);
  const wasPending = useRef(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/account/orders/${encodeURIComponent(id)}`, { cache: "no-store" });
      if (res.status === 401) return setState({ status: "signed_out" });
      if (res.status === 404) return setState({ status: "not_found" });
      const parsed = responseSchema.safeParse(await res.json());
      // A failed poll keeps what is already on screen.
      setState((old) => (parsed.success ? { status: "ready", data: parsed.data } : old.status === "ready" ? old : { status: "error" }));
    } catch {
      setState((old) => (old.status === "ready" ? old : { status: "error" }));
    }
  }, [id]);

  useEffect(() => void load(), [load]);

  useEffect(() => {
    const reload = () => void load();
    window.addEventListener(JOBS_RAN_EVENT, reload);
    window.addEventListener("focus", reload);
    return () => {
      window.removeEventListener(JOBS_RAN_EVENT, reload);
      window.removeEventListener("focus", reload);
    };
  }, [load]);

  const status = state.status === "ready" ? state.data.order.status : null;

  useEffect(() => {
    if (!status || status === "CANCELLED") return;
    track("order");
    if (status !== "PENDING") track("paid");
    if (status === "LIVE") track("live");
  }, [status]);

  useEffect(() => {
    if (status !== "PENDING" || !confirming || polls >= MAX_POLLS) return;
    const timer = setTimeout(() => void load().then(() => setPolls((n) => n + 1)), POLL_MS);
    return () => clearTimeout(timer);
  }, [status, confirming, polls, load]);

  // A payment that just landed took its products out of the cart.
  useEffect(() => {
    if (status === "PENDING") wasPending.current = true;
    if (status === "PAID" && (wasPending.current || confirming)) void client.invalidateQueries({ queryKey: CART_KEY });
  }, [status, confirming, client]);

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

  const { order, payUrl, verifyUrl, milestones } = state.data;
  const paid = PAID.includes(order.status);
  const receiptUrl = `/api/orders/${order.id}/receipt`;
  const stage = routeStage(order.status);
  const time = new Intl.DateTimeFormat(`${locale}-IN`, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "Asia/Kolkata" });
  const day = new Intl.DateTimeFormat(`${locale}-IN`, { day: "numeric", month: "short", timeZone: "UTC" });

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

      <div aria-live="polite">
        {order.status === "PENDING" && confirming && (
          <Card className="flex items-center gap-3" data-testid="confirming">
            <Loader2 className="h-6 w-6 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-bold">{t("order.confirming")}</p>
              <p className="text-sm text-[var(--color-muted)]">{t(polls >= MAX_POLLS ? "order.stillWaiting" : "order.confirmingNote")}</p>
              {polls >= MAX_POLLS && (
                <button type="button" className="min-h-[44px] text-sm font-bold underline" onClick={() => setPolls(0)}>
                  {t("general.try_again")}
                </button>
              )}
            </div>
          </Card>
        )}
        {order.status === "PENDING" && !confirming && payUrl && (
          <Card className="space-y-3">
            <p className="text-sm">{t("order.awaiting")}</p>
            <Button asChild size="lg" className="w-full text-base">
              <Link href={payUrl}>{t("order.payNow")}</Link>
            </Button>
          </Card>
        )}
        {paid && (
          <Card className="space-y-2 text-center" data-testid="paid">
            {confirming && <Confetti />}
            <CheckCircle2 className="mx-auto h-10 w-10 text-[var(--color-success)]" aria-hidden="true" />
            <p className="text-lg font-extrabold">{t("order.confirmed")}</p>
            <p className="text-xs text-[var(--color-muted)]">{t("order.testMoney")}</p>
          </Card>
        )}
        {order.status === "CANCELLED" && (
          <Card className="space-y-3 text-center" data-testid="cancelled">
            <XCircle className="mx-auto h-10 w-10 text-[var(--color-danger)]" aria-hidden="true" />
            <p className="text-lg font-extrabold">
              {t(order.cancelReason === "payment_failed" ? "order.failed" : order.cancelReason === "payment_expired" ? "order.expired" : "order.status_CANCELLED")}
            </p>
            {(order.cancelReason === "payment_failed" || order.cancelReason === "payment_expired") && (
              <>
                <p className="text-sm text-[var(--color-muted)]">{t("order.retryNote")}</p>
                <Button asChild size="lg" className="w-full text-base">
                  <Link href="/checkout">{t("order.retry")}</Link>
                </Button>
              </>
            )}
          </Card>
        )}
      </div>

      {order.status !== "CANCELLED" && <PushPrompt />}

      {order.status !== "CANCELLED" && (
        <Button
          type="button"
          variant="outline"
          className="w-full min-h-[44px] text-sm"
          data-testid="order-ask-sathi"
          onClick={() => openAskSathi({ context: { page: "order", orderId: order.id }, send: t("ask.whereInstall") })}
        >
          {t("ask.whereInstall")}
        </Button>
      )}

      {order.timeline.length > 0 && (
        <Card className="space-y-2" data-testid="order-updates">
          <h2 className="text-lg font-bold">{t("order.updates")}</h2>
          {order.timeline.some((e) => e.by === "sim") && <Pill variant="simulated">{t("order.simClock")}</Pill>}
          <ol className="space-y-2">
            {order.timeline.map((e) => (
              <li key={`${e.status}-${e.at}`} className="flex flex-wrap justify-between gap-x-3 text-sm">
                <span className="font-semibold">{t(`order.status_${e.status}` as TranslationKey)}</span>
                <time className="text-[var(--color-muted)]" dateTime={e.at}>
                  {time.format(new Date(e.at))}
                </time>
              </li>
            ))}
          </ol>
        </Card>
      )}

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
        {verifyUrl && (
          <Link href={verifyUrl} className="inline-flex min-h-[44px] items-center text-sm font-bold text-[#B30022] underline">
            {t("receipt.verifyLink")}
          </Link>
        )}
      </Card>

      {paid && (
        <Card className="space-y-3" data-testid="receipt">
          <h2 className="text-lg font-bold">{t("order.receipt")}</h2>
          {/* eslint-disable-next-line @next/next/no-img-element -- a private PNG drawn per order; the image optimiser must not cache it */}
          <img src={receiptUrl} alt={t("order.receiptAlt", { id: order.id })} className="w-full rounded-xl border border-[var(--color-border)]" data-testid="receipt-image" />
          <Button asChild variant="outline" className="min-h-[44px] w-full text-sm">
            <a href={receiptUrl} download={`accel-sathi-receipt-${order.id}.png`}>
              {t("order.downloadReceipt")}
            </a>
          </Button>
          <Button asChild variant="secondary" className="min-h-[44px] w-full text-sm">
            <a href="#tracker">{t("order.track")}</a>
          </Button>
        </Card>
      )}

      {paid && milestones.length > 0 && (
        <Card className="scroll-mt-20 space-y-2" id="tracker" data-testid="order-tracker">
          <h2 className="text-lg font-bold">{t("order.trackTitle")}</h2>
          <Pill variant="simulated">{t("checkout.simulated")}</Pill>
          <p className="text-xs text-[var(--color-muted)]">{t("order.trackNote")}</p>
          {stage !== null && (
            <RouteTracker
              stage={stage}
              times={["PAID", ...PROGRESS_STEPS.map((p) => p.to)].map((reached) => {
                const event = order.timeline.find((e) => e.status === reached);
                return event && time.format(new Date(event.at));
              })}
            />
          )}
          <ol className="space-y-2">
            {milestones.map((m) => (
              <li key={m.stageId} className="flex justify-between gap-3 text-sm">
                <span>{t(`order.stage_${m.stageId}` as TranslationKey)}</span>
                <span className="shrink-0 text-[var(--color-muted)]">{day.format(new Date(`${m.date}T00:00:00Z`))}</span>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <Button asChild variant="outline" className="min-h-[44px] w-full text-sm">
        <Link href="/account/orders">{t("order.allOrders")}</Link>
      </Button>
    </div>
  );
}
