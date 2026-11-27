"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { useLocale } from "@/context/LocaleContext";
import { announceAccountChange, fetchMe } from "@/lib/accountClient";
import {
  REVIEW_REASONS,
  reviewDetailSchema,
  reviewQueueSchema,
  type ReviewAction,
  type ReviewDetail,
  type ReviewQueueData,
  type ReviewReason,
} from "@/lib/reviewContract";

const SignInSheet = dynamic(() => import("@/components/account/SignInSheet").then((m) => m.SignInSheet), { ssr: false });

const PAGE = 8;
type State = { kind: "loading" } | { kind: "locked" } | { kind: "error" } | { kind: "ready"; data: ReviewQueueData };

/** The KYC human review queue. The server answers only a signed-in reviewer. */
export function ReviewQueue() {
  const { t } = useLocale();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [shown, setShown] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ReviewDetail | "loading" | "error" | null>(null);
  const [reason, setReason] = useState<ReviewReason | "">("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [sheetUsed, setSheetUsed] = useState(false);
  const [otpMode, setOtpMode] = useState<"demo" | "live">("live");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/console/review", { cache: "no-store" });
      if (res.status === 404) {
        setState({ kind: "locked" });
        const me = await fetchMe().catch(() => null);
        if (me) setOtpMode(me.otpMode);
        return;
      }
      setState({ kind: "ready", data: reviewQueueSchema.parse(await res.json()) });
    } catch {
      setState({ kind: "error" });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function open(id: string) {
    setReason("");
    setMessage(null);
    if (openId === id) return setOpenId(null);
    setOpenId(id);
    setDetail("loading");
    try {
      const res = await fetch(`/api/console/review?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      setDetail(reviewDetailSchema.parse(await res.json()));
    } catch {
      setDetail("error");
    }
  }

  async function act(id: string, action: ReviewAction) {
    if (action !== "approve" && !reason) return setMessage(t("review.needReason"));
    setBusy(true);
    try {
      const res = await fetch("/api/console/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, ...(action === "approve" ? {} : { reason }) }),
      });
      setMessage(t(res.ok ? `review.done_${action}` : res.status === 409 ? "review.notOpen" : "review.actionFailed"));
      if (res.ok || res.status === 409) {
        setOpenId(null);
        await load();
      }
    } catch {
      setMessage(t("review.actionFailed"));
    } finally {
      setBusy(false);
    }
  }

  const ordered = state.kind === "ready" ? [...state.data.cases].sort((a, b) => Number(!!b.persona) - Number(!!a.persona)) : [];

  return (
    <Card className="p-4 sm:p-5 space-y-3" data-testid="review-queue">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-bold text-[var(--color-ink)]">
          {t("review.title")}
          {state.kind === "ready" && (
            <span data-testid="review-count" className="ml-2 rounded-full bg-[var(--color-brand-tint)] px-2.5 py-0.5 text-sm text-[var(--color-brand)]">
              {state.data.count}
            </span>
          )}
        </h2>
        <Pill variant="simulated" label={t("review.demoData")} />
      </div>

      <p aria-live="polite" data-testid="review-message" className="text-sm font-semibold text-[var(--color-ink)] empty:hidden">
        {message}
      </p>

      {state.kind === "loading" && <p role="status" className="text-sm text-[var(--color-muted)]">{t("review.loading")}</p>}
      {state.kind === "error" && (
        <div role="alert" className="space-y-2">
          <p className="text-sm text-[var(--color-ink)]">{t("review.loadError")}</p>
          <Button type="button" variant="outline" className="min-h-[44px] text-sm" onClick={() => void load()}>{t("review.retry")}</Button>
        </div>
      )}
      {state.kind === "locked" && (
        <div data-testid="review-locked" className="space-y-2">
          <p className="text-sm text-[var(--color-muted)]">{t("review.locked")}</p>
          {otpMode === "demo" && <p className="text-xs text-[var(--color-muted)] break-words">{t("review.demoLogin")}</p>}
          <Button
            type="button"
            className="min-h-[44px] text-sm"
            onClick={() => {
              setSheetUsed(true);
              setSheet(true);
            }}
          >
            {t("review.signIn")}
          </Button>
        </div>
      )}

      {state.kind === "ready" && state.data.count === 0 && <p className="text-sm text-[var(--color-muted)]">{t("review.empty")}</p>}
      {state.kind === "ready" && state.data.count > 0 && (
        <>
          <p className="text-xs text-[var(--color-muted)]">{t("review.order")}</p>
          <ul className="space-y-2">
            {ordered.slice(0, shown).map((c) => (
              <li key={c.id} className="rounded-xl border border-[var(--color-border)]">
                <button
                  type="button"
                  aria-expanded={openId === c.id}
                  data-testid={c.persona ? "review-case-persona" : "review-case"}
                  onClick={() => void open(c.id)}
                  className="flex w-full min-h-[44px] flex-wrap items-center justify-between gap-2 p-3 text-left"
                >
                  <span className="text-sm font-semibold text-[var(--color-ink)]">
                    {c.persona ? t("review.personaCase", { name: c.persona }) : <span className="font-mono text-xs break-all">{c.id}</span>}
                  </span>
                  <span className="text-xs text-[var(--color-muted)]">
                    {c.ruleCodes.join(", ")} · {t("review.age", { n: c.ageDays })} · {t(c.demo ? "review.demoData" : "review.live")}
                  </span>
                </button>

                {openId === c.id && (
                  <div className="space-y-3 border-t border-[var(--color-border)] p-3" data-testid="review-detail">
                    {detail === "loading" && <p role="status" className="text-sm text-[var(--color-muted)]">{t("review.loading")}</p>}
                    {detail === "error" && <p role="alert" className="text-sm text-[#C62828]">{t("review.loadError")}</p>}
                    {detail && typeof detail === "object" && (
                      <>
                        <div className="rounded-xl bg-[var(--color-background)] p-3 text-xs text-[var(--color-ink)] space-y-1">
                          <p className="font-bold">{t("review.brief")}</p>
                          {detail.case.ruleCodes.map((code) => (
                            <p key={code}>
                              <a href={`/trust#rule-${code}`} className="font-mono underline">{code}</a>: {t(`review.rule_${code}`)}
                            </p>
                          ))}
                        </div>

                        {detail.fields.length === 0 ? (
                          <p className="text-xs text-[var(--color-muted)]">{t("review.noFields")}</p>
                        ) : (
                          <dl className="space-y-1">
                            {detail.fields.map((f) => (
                              <div key={f.name} className="flex items-start justify-between gap-3 text-xs">
                                <dt className="text-[var(--color-muted)]">{t(`docReader.field_${f.name}`)}</dt>
                                <dd className="text-right font-mono font-semibold text-[var(--color-ink)] break-all">
                                  {f.value}
                                  {f.confidence !== null && <span className="inline-block whitespace-nowrap pl-1 font-normal text-[var(--color-muted)]">({Math.round(f.confidence * 100)}%)</span>}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        )}

                        {detail.history.length > 0 && (
                          <div className="text-xs text-[var(--color-muted)]">
                            <p className="font-bold text-[var(--color-ink)]">{t("review.history")}</p>
                            <ul>
                              {detail.history.map((h, i) => (
                                <li key={`${h.at}-${i}`}>
                                  {h.at.slice(0, 10)} · <span className="font-mono">{h.action}</span> · {t(`review.by_${h.by}`)}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <label className="block text-xs font-semibold text-[var(--color-ink)]">
                          {t("review.reasonLabel")}
                          <select
                            value={reason}
                            onChange={(e) => setReason(e.target.value as ReviewReason | "")}
                            className="mt-1 block w-full min-h-[44px] rounded-xl border border-[var(--color-border)] bg-white px-2 text-sm"
                          >
                            <option value="">{t("review.chooseReason")}</option>
                            {REVIEW_REASONS.map((r) => (
                              <option key={r} value={r}>{t(`review.reason_${r}`)}</option>
                            ))}
                          </select>
                        </label>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <Button type="button" className="min-h-[44px] text-sm" disabled={busy} onClick={() => void act(c.id, "approve")}>{t("review.approve")}</Button>
                          <Button type="button" variant="outline" className="min-h-[44px] text-sm" disabled={busy} onClick={() => void act(c.id, "request_fix")}>{t("review.requestFix")}</Button>
                          <Button type="button" variant="outline" className="min-h-[44px] text-sm text-[#C62828]" disabled={busy} onClick={() => void act(c.id, "reject")}>{t("review.reject")}</Button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {ordered.length > shown && (
            <Button type="button" variant="outline" className="w-full min-h-[44px] text-sm" onClick={() => setShown((n) => n + PAGE)}>
              {t("review.more")}
            </Button>
          )}
        </>
      )}

      {sheetUsed && (
        <SignInSheet
          open={sheet}
          onOpenChange={(next) => {
            setSheet(next);
            if (!next) {
              announceAccountChange();
              void load();
            }
          }}
          otpMode={otpMode}
          doneText={t("review.signedIn")}
          onSignedIn={async () => true}
        />
      )}
    </Card>
  );
}
