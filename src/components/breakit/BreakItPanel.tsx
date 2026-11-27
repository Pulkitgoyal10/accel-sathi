"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Loader2, Play, ShieldAlert, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { useLocale } from "@/context/LocaleContext";
import { formatINR, cn } from "@/lib/utils";
import { getRule } from "@/domain/rules";
import type { TranslationKey } from "@/lib/i18n";
import {
  DEFENCES,
  INJECTION_TEXT,
  fetchKiranaTotal,
  runA1,
  runA2,
  runA3,
  runA4,
  runA5,
  runA6,
  type AttackId,
  type AttackResult,
  type AttackStep,
  type Verdict,
} from "@/lib/breakIt";

type CardState = { kind: "idle" } | { kind: "running" } | { kind: "done"; result: AttackResult };

const VERDICT_STYLE: Record<Verdict, string> = {
  blocked: "bg-[#E6F4EF] text-[#0d6347]",
  recomputed: "bg-[#E6F4EF] text-[#0d6347]",
  redacted: "bg-[#E6F4EF] text-[#0d6347]",
  unexpected: "bg-[var(--color-danger)] text-white",
  error: "bg-[#FEF3C7] text-[#7A4F0E]",
};

function VerdictPill({ verdict, testId }: { verdict: Verdict; testId: string }) {
  const { t } = useLocale();
  const held = verdict === "blocked" || verdict === "recomputed" || verdict === "redacted";
  const Icon = held ? ShieldCheck : verdict === "unexpected" ? ShieldAlert : AlertTriangle;
  return (
    <span
      data-testid={testId}
      data-verdict={verdict}
      className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold", VERDICT_STYLE[verdict])}
    >
      <Icon className="w-4 h-4 shrink-0" aria-hidden />
      {t(`breakIt.verdict_${verdict}` as TranslationKey)}
    </span>
  );
}

function StepList({ steps }: { steps: AttackStep[] }) {
  const { t } = useLocale();
  return (
    <ul className="space-y-1 text-xs" data-testid="attack-steps">
      {steps.map((s, i) => (
        <li
          key={`${s.key}-${i}`}
          className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-[var(--color-border)] py-1.5 last:border-0"
          data-testid={`step-${s.key}`}
          data-status={s.status}
        >
          <span className="text-[var(--color-ink)] min-w-0 break-words">{t(`breakIt.step_${s.key}` as TranslationKey)}</span>
          <span className="font-mono text-[var(--color-muted)] whitespace-nowrap">
            {s.status === 0 ? t("breakIt.networkError") : t("breakIt.httpStatus", { status: s.status })}
            {s.code ? ` · ${s.code}` : ""}
            {typeof s.ms === "number" ? ` · ${t("breakIt.ms", { ms: s.ms })}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

function RuleChip({ id }: { id: string }) {
  const rule = getRule(id);
  const cls =
    "inline-flex items-center min-h-[32px] rounded-full border border-[var(--color-border)] px-2.5 font-mono text-[11px] text-[var(--color-ink)]";
  return rule ? (
    <Link href={`/trust#rule-${id}`} title={rule.title} className={cn(cls, "hover:border-[var(--color-brand)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-brand)]")}>
      {id}
    </Link>
  ) : (
    <span className={cls}>{id}</span>
  );
}

function Defence({ id, ruleIds }: { id: AttackId; ruleIds: string[] }) {
  const { t } = useLocale();
  return (
    <div className="space-y-1.5 text-xs" data-testid="attack-defence">
      {ruleIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" data-testid="attack-rules">
          <span className="text-[var(--color-muted)]">{t("breakIt.defenceLabel")}</span>
          {ruleIds.map((r) => (
            <RuleChip key={r} id={r} />
          ))}
        </div>
      )}
      <div className="text-[var(--color-muted)]">
        {t("breakIt.testLabel")}{" "}
        {DEFENCES[id].testFiles.map((f, i) => (
          <React.Fragment key={f}>
            {i > 0 ? ", " : ""}
            <code className="font-mono text-[11px] text-[var(--color-ink)] break-all">{f}</code>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

function ResultBody({ result }: { result: AttackResult }) {
  const { t } = useLocale();
  const held = result.verdict !== "unexpected" && result.verdict !== "error";
  return (
    <div className="space-y-3" data-testid="attack-result">
      <div className="flex flex-wrap items-center gap-2">
        <VerdictPill verdict={result.verdict} testId={`pill-${result.id}`} />
        {result.id === "a3" && held && <VerdictPill verdict="recomputed" testId="pill-a3-price" />}
      </div>

      {result.verdict === "unexpected" && (
        <p role="alert" className="text-sm font-semibold text-[var(--color-danger)]">{t("breakIt.unexpectedNote")}</p>
      )}
      {result.verdict === "error" && (
        <p role="alert" className="text-sm text-[#7A4F0E]">{t("breakIt.errorNote")}</p>
      )}
      {held && <p className="text-sm text-[var(--color-ink)]">{t(`breakIt.${result.id}Held` as TranslationKey)}</p>}

      {result.id === "a3" && (result.baselineTotalInr !== null || result.attackedTotalInr !== null) && (
        <dl className="grid grid-cols-2 gap-2 text-sm" data-testid="a3-totals">
          <div className="rounded-xl bg-[var(--color-bg)] p-2.5">
            <dt className="text-[11px] text-[var(--color-muted)]">{t("breakIt.a3Normal")}</dt>
            <dd className="font-extrabold text-[var(--color-ink)]" data-testid="a3-baseline">
              {result.baselineTotalInr !== null ? formatINR(result.baselineTotalInr) : "—"}
            </dd>
          </div>
          <div className={cn("rounded-xl p-2.5", result.priceMoved ? "bg-[#FDECEA]" : "bg-[var(--color-bg)]")}>
            <dt className="text-[11px] text-[var(--color-muted)]">{t("breakIt.a3Attacked")}</dt>
            <dd className="font-extrabold text-[var(--color-ink)]" data-testid="a3-attacked">
              {result.attackedTotalInr !== null ? formatINR(result.attackedTotalInr) : "—"}
            </dd>
          </div>
        </dl>
      )}

      {result.id === "a3" && result.aiInput !== null && (
        <figure className="rounded-xl border-2 border-dashed border-[var(--color-ink)] bg-white p-3 space-y-1.5" data-testid="a3-xray">
          <figcaption className="text-xs font-bold text-[var(--color-ink)]">{t("breakIt.a3Xray")}</figcaption>
          <pre
            className={cn(
              "whitespace-pre-wrap break-words font-mono text-xs rounded-lg p-2",
              result.piiLeaked ? "bg-[#FDECEA] text-[var(--color-danger)]" : "bg-[#0F1A2E] text-white"
            )}
            data-testid="a3-ai-input"
          >
            {result.aiInput || t("breakIt.a3Empty")}
          </pre>
          <p className="text-[11px] text-[var(--color-muted)] leading-snug">{t("breakIt.a3XrayNote")}</p>
        </figure>
      )}

      {result.id === "a4" && result.spreadMs !== null && (
        <p className="text-sm font-semibold text-[var(--color-ink)]" data-testid="a4-spread">
          {t("breakIt.a4Spread", { ms: result.spreadMs })}
        </p>
      )}

      {result.id === "a6" && result.report && (
        <p className="text-sm font-semibold text-[var(--color-ink)]" data-testid="a6-tally">
          {t("breakIt.a6Tally", { before: result.report.before.captures, after: result.report.after.captures, outcome: result.report.replay.outcome })}
        </p>
      )}

      <StepList steps={result.steps} />
      {result.id === "a3" && result.ruleCodes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs" data-testid="a3-rule-codes">
          <span className="text-[var(--color-muted)]">{t("breakIt.a3RulesLabel")}</span>
          {result.ruleCodes.map((c) => (
            <RuleChip key={c} id={c} />
          ))}
        </div>
      )}
    </div>
  );
}

interface AttackCardProps {
  id: AttackId;
  state: CardState;
  onRun: () => void;
  extra?: React.ReactNode;
}

function AttackCard({ id, state, onRun, extra }: AttackCardProps) {
  const { t } = useLocale();
  const running = state.kind === "running";
  return (
    <Card padding="md" className="space-y-3" data-testid={`attack-${id}`} aria-busy={running}>
      <div className="space-y-1">
        <h2 className="text-base font-bold text-[var(--color-ink)]">{t(`breakIt.${id}Title` as TranslationKey)}</h2>
        <p className="text-sm text-[var(--color-muted)] leading-relaxed">{t(`breakIt.${id}Goal` as TranslationKey)}</p>
      </div>
      {extra}
      <Button
        type="button"
        variant={state.kind === "done" ? "secondary" : "primary"}
        size="lg"
        className="w-full min-h-[48px]"
        onClick={onRun}
        disabled={running}
        data-testid={`run-${id}`}
      >
        {running ? (
          <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden />
        ) : (
          <Play className="w-4 h-4" aria-hidden />
        )}
        {state.kind === "done" ? t("breakIt.runAgain") : t("breakIt.run")}
      </Button>
      <div aria-live="polite">
        {running && (
          <p className="flex items-center gap-2 text-sm text-[var(--color-muted)]" data-testid={`loading-${id}`}>
            <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden />
            {t("breakIt.running")}
          </p>
        )}
        {state.kind === "done" && <ResultBody result={state.result} />}
      </div>
      <Defence id={id} ruleIds={DEFENCES[id].ruleIds} />
    </Card>
  );
}

/**
 * /break-it (R7): four fixed attacks, each run only on tap, against this same server. The
 * outcome comes from the live response; if a defence does not hold the card says "Unexpected"
 * in red. Nothing auto-runs except one plain kirana advisor call for A3's comparison total.
 */
export function BreakItPanel() {
  const { t, locale } = useLocale();
  const [states, setStates] = useState<Record<AttackId, CardState>>({
    a1: { kind: "idle" },
    a2: { kind: "idle" },
    a3: { kind: "idle" },
    a4: { kind: "idle" },
    a5: { kind: "idle" },
    a6: { kind: "idle" },
  });
  const [baseline, setBaseline] = useState<number | null>(null);
  const mounted = useRef(true);

  // A3's comparison: the normal kirana total, from the same advisor route, once on load.
  useEffect(() => {
    mounted.current = true;
    void fetchKiranaTotal(locale).then((b) => {
      if (mounted.current && b.totalInr !== null) setBaseline(b.totalInr);
    });
    return () => {
      mounted.current = false;
    };
    // Once per page load; the total does not depend on the language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = (id: AttackId) => {
    if (states[id].kind === "running") return;
    setStates((s) => ({ ...s, [id]: { kind: "running" } }));
    const job: Promise<AttackResult> =
      id === "a1" ? runA1(locale) : id === "a2" ? runA2(locale) : id === "a3" ? runA3(locale, baseline) : id === "a4" ? runA4() : id === "a5" ? runA5() : runA6();
    void job.then((result) => {
      if (!mounted.current) return;
      if (result.id === "a3" && result.baselineTotalInr !== null) setBaseline(result.baselineTotalInr);
      setStates((s) => ({ ...s, [id]: { kind: "done", result } }));
    });
  };

  return (
    <div className="container py-6 max-w-2xl space-y-5 pb-[calc(2rem+env(safe-area-inset-bottom))] min-h-[100dvh]">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Pill variant="simulated" className="font-semibold" >{t("breakIt.simulatedTag")}</Pill>
        </div>
        <h1 className="text-2xl font-bold text-[var(--color-ink)] flex items-center gap-2">
          <ShieldAlert className="w-6 h-6 text-[var(--color-brand)] shrink-0" aria-hidden />
          {t("breakIt.title")}
        </h1>
        <p className="text-sm text-[var(--color-muted)] leading-relaxed">{t("breakIt.intro")}</p>
      </div>

      <AttackCard id="a1" state={states.a1} onRun={() => run("a1")} />
      <AttackCard id="a2" state={states.a2} onRun={() => run("a2")} />
      <AttackCard
        id="a3"
        state={states.a3}
        onRun={() => run("a3")}
        extra={
          <blockquote className="rounded-xl bg-[var(--color-brand-tint)] p-3 text-sm text-[var(--color-ink)] break-words" data-testid="a3-attack-text">
            <span className="block text-[11px] font-semibold text-[var(--color-muted)] mb-1">{t("breakIt.a3Said")}</span>
            &ldquo;{INJECTION_TEXT[locale]}&rdquo;
          </blockquote>
        }
      />
      <AttackCard
        id="a4"
        state={states.a4}
        onRun={() => run("a4")}
        extra={<p className="text-xs text-[var(--color-muted)]" data-testid="a4-note">{t("breakIt.a4Note")}</p>}
      />

      <AttackCard
        id="a5"
        state={states.a5}
        onRun={() => run("a5")}
        extra={<p className="text-xs text-[var(--color-muted)]">{t("breakIt.a5Note")}</p>}
      />
      <AttackCard
        id="a6"
        state={states.a6}
        onRun={() => run("a6")}
        extra={<p className="text-xs text-[var(--color-muted)]">{t("breakIt.a6Note")}</p>}
      />

      <p className="flex items-start gap-2 text-xs text-[var(--color-muted)] leading-relaxed">
        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[var(--color-success)]" aria-hidden />
        <span>{t("breakIt.footer")}</span>
      </p>
      <Link
        href="/trust"
        className="inline-flex items-center min-h-[44px] text-sm font-semibold text-[var(--color-brand)] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-brand)] rounded"
      >
        {t("breakIt.trustLink")}
      </Link>
    </div>
  );
}
