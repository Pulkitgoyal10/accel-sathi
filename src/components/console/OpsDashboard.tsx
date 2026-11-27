"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { useLocale } from "@/context/LocaleContext";
import { ACCOUNT_EVENT } from "@/lib/accountClient";
import { OPS_ORDER_STATUSES, OPS_SEGMENTS, opsSchema, type OpsAction, type OpsData } from "@/lib/opsContract";
import { LiveNowPanel } from "./LiveNowPanel";
import { ReviewQueue } from "./ReviewQueue";

type State = { kind: "loading" } | { kind: "public" } | { kind: "error" } | { kind: "ready"; data: OpsData };

const money = (n: number) => `₹${new Intl.NumberFormat("en-IN").format(n)}`;
const select = "min-h-[44px] w-full rounded-xl border border-[var(--color-border)] bg-white px-3 text-base";

/**
 * A signed-in reviewer gets the operations tabs. Everyone else keeps the public demo panel and the
 * review queue's sign-in message; the server sends them no operations data.
 */
export function OpsDashboard() {
  const { t, locale } = useLocale();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [status, setStatus] = useState("");
  const [segment, setSegment] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const query = new URLSearchParams({ ...(status && { status }), ...(segment && { segment }) });
      const res = await fetch(`/api/console/ops?${query}`, { cache: "no-store" });
      if (res.status === 404) return setState({ kind: "public" });
      setState({ kind: "ready", data: opsSchema.parse(await res.json()) });
    } catch {
      setState({ kind: "error" });
    }
  }, [status, segment]);

  useEffect(() => {
    void load();
    const reload = () => void load();
    window.addEventListener(ACCOUNT_EVENT, reload);
    return () => window.removeEventListener(ACCOUNT_EVENT, reload);
  }, [load]);

  async function act(action: OpsAction, id: string) {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/console/ops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, id }),
      });
      if (!res.ok) setFailed(true);
      await load();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (state.kind === "loading") return <Skeleton className="h-40 w-full" />;
  if (state.kind !== "ready") {
    return (
      <>
        {state.kind === "error" && (
          <p role="alert" className="text-sm text-[var(--color-danger)]">
            {t("ops.error")}{" "}
            <button type="button" className="min-h-[44px] font-bold underline" onClick={() => void load()}>
              {t("general.try_again")}
            </button>
          </p>
        )}
        <LiveNowPanel />
        <ReviewQueue />
      </>
    );
  }

  const { kpis, handoffs, orders, failures, popularity } = state.data;
  const date = new Intl.DateTimeFormat(`${locale}-IN`, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const when = (iso: string) => date.format(new Date(iso));
  const demo = (is: boolean) => <Pill variant="simulated">{t(is ? "ops.demo" : "ops.live")}</Pill>;
  const empty = <Card className="text-sm text-[var(--color-muted)]">{t("ops.empty")}</Card>;
  const most = Math.max(1, ...popularity.map((p) => p.orders));

  return (
    <div className="space-y-4" data-testid="ops-dashboard">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(Object.keys(kpis) as (keyof typeof kpis)[]).map((key) => (
          <div key={key} className="flex flex-col-reverse rounded-2xl border border-[var(--color-border)] bg-white p-3" data-testid={`kpi-${key}`}>
            <dt className="text-xs text-[var(--color-muted)]">{t(`ops.kpi.${key}`)}</dt>
            <dd className="text-2xl font-extrabold">{kpis[key].toLocaleString("en-IN")}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-[var(--color-muted)]">{t("ops.kpiNote")}</p>
      {failed && (
        <p role="alert" className="text-sm text-[var(--color-danger)]">
          {t("ops.actionFailed")}
        </p>
      )}

      <Tabs defaultValue="review">
        <TabsList className="flex w-full justify-start overflow-x-auto">
          {(["review", "handoffs", "orders", "payments", "demand"] as const).map((tab) => (
            <TabsTrigger key={tab} value={tab} className="min-h-[44px] shrink-0">
              {t(`ops.tab.${tab}`)}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="review">
          <ReviewQueue />
        </TabsContent>

        <TabsContent value="handoffs" className="space-y-2">
          {handoffs.length === 0 && empty}
          {handoffs.map((h) => (
            <Card key={h.id} className="space-y-2" data-testid="ops-handoff" data-status={h.status}>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <strong>{t(`ops.handoff.${h.status}`)}</strong>
                <span className="font-mono">{h.reasonCode}</span>
                <span className="text-[var(--color-muted)]">{when(h.createdAt)}</span>
                {demo(h.demo)}
              </div>
              <p className="text-sm" lang="en">
                {h.brief}
              </p>
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px] w-full text-sm"
                disabled={busy}
                onClick={() => void act(h.status === "OPEN" ? "claim" : "resolve", h.id)}
              >
                {t(h.status === "OPEN" ? "ops.claim" : "ops.resolve")}
              </Button>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="orders" className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold">
              {t("ops.filterStatus")}
              <select className={select} value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">{t("ops.all")}</option>
                {OPS_ORDER_STATUSES.map((v) => (
                  <option key={v} value={v}>
                    {t(`order.status_${v}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold">
              {t("ops.filterSegment")}
              <select className={select} value={segment} onChange={(e) => setSegment(e.target.value)}>
                <option value="">{t("ops.all")}</option>
                {OPS_SEGMENTS.map((v) => (
                  <option key={v} value={v}>
                    {t(`products.segment.${v}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {orders.length === 0 && empty}
          <ul className="space-y-2">
            {orders.map((o) => (
              <li
                key={o.id}
                data-testid="ops-order"
                data-stuck={o.stuck}
                className={`rounded-2xl border bg-white p-3 text-sm ${o.stuck ? "border-[var(--color-warning)] bg-[#FEF3C7]" : "border-[var(--color-border)]"}`}
              >
                <p className="break-all font-mono text-xs">{o.id}</p>
                <p className="flex flex-wrap items-center gap-2">
                  <strong>{t(`order.status_${o.status}`)}</strong>
                  <span>{money(o.totalInr)}</span>
                  {o.segment && <span>{t(`products.segment.${o.segment}`)}</span>}
                  <span className="text-[var(--color-muted)]">{when(o.createdAt)}</span>
                  {demo(o.demo)}
                </p>
                {o.stuck && <p className="font-bold text-[var(--color-warning)]">{t("ops.stuck")}</p>}
              </li>
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="payments" className="space-y-2">
          <p className="text-xs text-[var(--color-muted)]">{t("ops.paymentsNote")}</p>
          {failures.length === 0 && empty}
          {failures.map((f) => (
            <Card key={f.paymentId} className="space-y-2" data-testid="ops-failure">
              <p className="break-all font-mono text-xs">{f.orderId}</p>
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <strong>{money(f.amountInr)}</strong>
                <span className="text-[var(--color-muted)]">{when(f.createdAt)}</span>
                {demo(f.demo)}
              </p>
              <Button type="button" variant="outline" className="min-h-[44px] w-full text-sm" disabled={busy || f.sent} onClick={() => void act("retry_link", f.paymentId)}>
                {t(f.sent ? "ops.retrySent" : "ops.sendRetry")}
              </Button>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="demand" className="space-y-3">
          <Card className="space-y-2">
            <h2 className="text-base font-bold">{t("ops.popularity")}</h2>
            {popularity.length === 0 && <p className="text-sm text-[var(--color-muted)]">{t("ops.empty")}</p>}
            <ul className="space-y-2">
              {popularity.map((p) => (
                <li key={p.productId} className="text-sm">
                  <span className="flex justify-between gap-2">
                    <span>{p.name}</span>
                    <strong>{p.orders.toLocaleString("en-IN")}</strong>
                  </span>
                  <span className="block h-2 rounded-full bg-[var(--color-border)]" aria-hidden="true">
                    <span className="block h-full rounded-full bg-[var(--color-brand)]" style={{ width: `${(p.orders / most) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <LiveNowPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
