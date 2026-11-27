"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { useLocale } from "@/context/LocaleContext";
import { impactStatsSchema, type ImpactStats } from "@/lib/impactContract";
import { JOBS_RAN_EVENT } from "@/lib/jobsEvent";
import aggregates from "@/data/aggregates.json";
import { Ticker } from "./Ticker";

const INK = "#0F1A2E";
const AXIS = { fontSize: 10, fill: "#5B6475" };
const SLICE: Record<string, string> = { captured: "#12805C", succeeded: "#12805C", paid: "#12805C", failed: "#C62828", pending: "#B7791F" };
const SEGMENTS = ["micro", "prof", "multi", "mfg"];

type State = ImpactStats | "loading" | "error";

function Chart({ title, source, children }: { title: string; source: string; children: React.ReactNode }) {
  return (
    <figure className="space-y-1.5 min-w-0">
      <h3 className="text-sm font-bold text-[var(--color-ink)]">{title}</h3>
      {children}
      <figcaption className="text-[11px] text-[var(--color-muted)]">{source}</figcaption>
    </figure>
  );
}

const pct = (live: number, landing: number) => (landing > 0 ? Math.round((live / landing) * 1000) / 10 : 0);

export function DeploymentPanel() {
  const { t } = useLocale();
  const [data, setData] = useState<State>("loading");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/impact/stats", { cache: "no-store" });
      setData(impactStatsSchema.parse(await res.json()));
    } catch {
      setData((old) => (typeof old === "object" ? old : "error"));
    }
  }, []);

  useEffect(() => {
    void load();
    window.addEventListener(JOBS_RAN_EVENT, load);
    return () => window.removeEventListener(JOBS_RAN_EVENT, load);
  }, [load]);

  const demo = t("impact.dep.sourceSeed");
  let body: React.ReactNode;

  if (data === "loading") {
    body = (
      <div aria-busy="true" className="space-y-3">
        <span role="status" className="sr-only">{t("impact.dep.loading")}</span>
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  } else if (data === "error") {
    body = (
      <div role="alert" className="space-y-2">
        <p className="text-sm text-[var(--color-ink)]">{t("impact.dep.error")}</p>
        <Button type="button" variant="outline" className="min-h-[44px] text-sm" onClick={() => void load()}>{t("impact.dep.retry")}</Button>
      </div>
    );
  } else {
    const daily = data.seeded.daily.map((d) => ({ day: d.day.slice(5), rate: pct(d.live, d.landing) }));
    const segments = data.seeded.segments
      .filter((s) => SEGMENTS.includes(s.segment))
      .map((s) => ({ name: t(`impact.segment.${s.segment}` as "impact.segment.micro"), rate: pct(s.live, s.landing) }));
    const payments = Object.entries(
      data.payments.reduce<Record<string, number>>((a, p) => ({ ...a, [p.status]: (a[p.status] ?? 0) + p.count }), {})
    ).map(([status, value]) => ({ status, value }));
    const paymentTotal = payments.reduce((a, p) => a + p.value, 0);
    const nps = aggregates.npsByInstallDays.map((b) => ({ band: b.band.replace(" days", "d"), nps: b.netNpsScore, n: b.activatedCount }));
    const liveClicks = data.liveToday.reduce((a, s) => a + s.count, 0);

    body = (
      <div className="space-y-6">
        <dl className="grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl bg-[var(--color-background)] p-2.5">
            <dt className="text-[11px] text-[var(--color-muted)]">{t("impact.dep.ordersToday")}</dt>
            <dd className="text-lg font-black text-[var(--color-ink)]"><Ticker value={data.liveOrdersToday} /></dd>
          </div>
          <div className="rounded-xl bg-[var(--color-background)] p-2.5">
            <dt className="text-[11px] text-[var(--color-muted)]">{t("impact.dep.stepsToday")}</dt>
            <dd className="text-lg font-black text-[var(--color-ink)]"><Ticker value={liveClicks} testId="live-steps" /></dd>
          </div>
        </dl>
        {data.liveToday.length > 0 && (
          <p className="text-xs text-[var(--color-muted)]">
            {data.liveToday.map((s) => `${t(`impact.funnel.${s.stage}` as "impact.funnel.quote")} ${s.count}`).join(" · ")}
          </p>
        )}

        {daily.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">{t("impact.dep.empty")}</p>
        ) : (
          <Chart title={t("impact.dep.line")} source={`${demo} ${t("impact.dep.boundaryNote", { day: data.boundaryDay })}`}>
            <div className="h-56 w-full" data-testid="chart-conversion">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={daily} margin={{ top: 18, right: 8, left: -22, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E3E6EC" />
                  <XAxis dataKey="day" tick={AXIS} minTickGap={36} />
                  <YAxis tick={AXIS} unit="%" />
                  <Tooltip formatter={(v) => [`${v}%`, t("impact.dep.conversion")]} />
                  <ReferenceLine
                    x={data.boundaryDay.slice(5)}
                    stroke="#E4002B"
                    strokeDasharray="4 3"
                    label={{ value: t("impact.dep.boundary"), position: "top", fontSize: 10, fill: "#9B001D" }}
                  />
                  <Line type="monotone" dataKey="rate" stroke={INK} strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Chart>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          {segments.length > 0 && (
            <Chart title={t("impact.dep.segments")} source={demo}>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={segments} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
                    <XAxis type="number" tick={AXIS} unit="%" />
                    <YAxis type="category" dataKey="name" tick={AXIS} width={92} />
                    <Tooltip formatter={(v) => [`${v}%`, t("impact.dep.conversion")]} />
                    <Bar dataKey="rate" fill={INK} radius={[0, 4, 4, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Chart>
          )}

          <Chart title={t("impact.dep.nps")} source={`${t("impact.dep.sourceAggregates")} n = ${nps.map((b) => b.n).join(", ")}.`}>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={nps} margin={{ top: 8, right: 26, left: -22, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E3E6EC" />
                  <XAxis dataKey="band" tick={AXIS} interval={0} />
                  <YAxis tick={AXIS} />
                  <Tooltip formatter={(v) => [v, "NPS"]} />
                  <Line type="linear" dataKey="nps" stroke="#E4002B" strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Chart>

          {paymentTotal > 0 && (
            <Chart title={t("impact.dep.payments")} source={t("impact.dep.sourcePayments")}>
              <div className="flex flex-wrap items-center gap-3">
                <div className="h-36 w-36 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={payments} dataKey="value" nameKey="status" innerRadius={38} outerRadius={64} isAnimationActive={false}>
                        {payments.map((p) => (
                          <Cell key={p.status} fill={SLICE[p.status] ?? "#5B6475"} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="space-y-1 text-xs text-[var(--color-ink)]">
                  {payments.map((p) => (
                    <li key={p.status} className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SLICE[p.status] ?? "#5B6475" }} />
                      {p.status}: <strong>{p.value.toLocaleString("en-IN")}</strong> ({pct(p.value, paymentTotal)}%)
                    </li>
                  ))}
                </ul>
              </div>
            </Chart>
          )}
        </div>
      </div>
    );
  }

  return (
    <section aria-labelledby="dep-title" data-testid="impact-deployment">
      <Card className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="dep-title" className="text-lg font-bold text-[var(--color-ink)]">{t("impact.dep.title")}</h2>
          <Pill variant="simulated" label={t("impact.dep.pill")} />
        </div>
        <p className="text-xs text-[var(--color-muted)]">{t("impact.dep.intro")}</p>
        {body}
      </Card>
    </section>
  );
}
