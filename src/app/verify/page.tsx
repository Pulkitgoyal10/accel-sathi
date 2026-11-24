"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, XCircle, ShieldCheck, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useLocale } from "@/context/LocaleContext";
import { formatINR } from "@/lib/utils";
import { getRule } from "@/domain/rules";
import { tokenFromHash, verifyToken, type VerifyResponse } from "@/lib/verifyClient";
import type { TranslationKey } from "@/lib/i18n";

type ViewState =
  | { kind: "empty" }
  | { kind: "loading" }
  | { kind: "done"; result: VerifyResponse }
  | { kind: "error"; rateLimited: boolean };

/** Accepts a full /verify#t=... link, a bare "#t=..." fragment, or the token itself. */
function extractToken(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  const hashAt = text.indexOf("#");
  if (hashAt >= 0) return tokenFromHash(text.slice(hashAt));
  return text;
}

function StatusPill({ ok, label, testId, yes, no }: { ok: boolean; label: string; testId: string; yes: string; no: string }) {
  return (
    <li
      data-testid={testId}
      data-state={ok ? "pass" : "fail"}
      className={
        "flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold min-h-[44px] " +
        (ok ? "bg-[#E6F4EF] text-[#0d6347]" : "bg-[#FDECEA] text-[var(--color-danger)]")
      }
    >
      {ok ? <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden /> : <XCircle className="w-4 h-4 shrink-0" aria-hidden />}
      <span>{label}</span>
      <span className="sr-only">: {ok ? yes : no}</span>
    </li>
  );
}

/**
 * /verify (R5): paste or open a price link; the server checks the signature, re-runs the
 * same rules and says genuine / recomputed / matches. The token is read from the URL
 * fragment (#t=...), which browsers never send to the server, so no log ever holds it.
 */
export default function VerifyPage() {
  const { t } = useLocale();
  const [input, setInput] = useState("");
  const [view, setView] = useState<ViewState>({ kind: "empty" });
  const abortRef = useRef<AbortController | null>(null);

  const run = useCallback(async (token: string) => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setView({ kind: "loading" });
    const out = await verifyToken(token, { signal: ac.signal });
    if (ac.signal.aborted) return;
    if (out.ok) setView({ kind: "done", result: out.result });
    else if (out.status === 400) setView({ kind: "done", result: notGenuine() });
    else setView({ kind: "error", rateLimited: out.status === 429 });
  }, []);

  useEffect(() => {
    document.title = "Verify a price · Accel Sathi";
    const fromHash = () => {
      const token = tokenFromHash(window.location.hash);
      if (token) {
        setInput(token);
        void run(token);
      }
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => {
      window.removeEventListener("hashchange", fromHash);
      abortRef.current?.abort();
    };
  }, [run]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const token = extractToken(input);
    if (!token) {
      setView({ kind: "empty" });
      return;
    }
    void run(token);
  };

  return (
    <div className="container py-6 max-w-2xl space-y-5 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-[var(--color-ink)] flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-[var(--color-brand)] shrink-0" aria-hidden />
          {t("verifyUi.title")}
        </h1>
        <p className="text-sm text-[var(--color-muted)] leading-relaxed">{t("verifyUi.intro")}</p>
      </div>

      <Card padding="md">
        <form onSubmit={onSubmit} className="space-y-3">
          <label htmlFor="verify-token" className="block text-sm font-semibold text-[var(--color-ink)]">
            {t("verifyUi.pasteLabel")}
          </label>
          <textarea
            id="verify-token"
            data-testid="verify-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t("verifyUi.pastePlaceholder")}
            rows={3}
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="w-full rounded-xl border border-[var(--color-border)] bg-white p-3 text-xs font-mono break-all text-[var(--color-ink)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand)]"
          />
          <Button type="submit" variant="primary" size="lg" className="w-full min-h-[48px]" data-testid="verify-button" disabled={view.kind === "loading"}>
            {t("verifyUi.verifyButton")}
          </Button>
          <p className="text-[11px] text-[var(--color-muted)] leading-relaxed">{t("verifyUi.privacyNote")}</p>
        </form>
      </Card>

      <div aria-live="polite" data-testid="verify-result-region">
        {view.kind === "empty" && (
          <p className="text-sm text-[var(--color-muted)]" data-testid="verify-empty">{t("verifyUi.empty")}</p>
        )}
        {view.kind === "loading" && (
          <p className="flex items-center gap-2 text-sm text-[var(--color-muted)]" data-testid="verify-loading">
            <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden />
            {t("verifyUi.checking")}
          </p>
        )}
        {view.kind === "error" && (
          <p role="alert" className="text-sm text-[var(--color-danger)]" data-testid="verify-error">
            {view.rateLimited ? t("verifyUi.rateLimited") : t("verifyUi.error")}
          </p>
        )}
        {view.kind === "done" && <VerifyResult result={view.result} />}
      </div>
    </div>
  );
}

/** What a 400 (not a token at all) shows: the same "not genuine" view, nothing echoed. */
function notGenuine(): VerifyResponse {
  return {
    genuine: false, recomputed: false, matches: false, code: "TOKEN_INVALID",
    items: [], monthlyTotalInr: null, ruleCodes: [], expiresAt: null,
  };
}

function VerifyResult({ result }: { result: VerifyResponse }) {
  const { t } = useLocale();
  const yes = t("verifyUi.yes");
  const no = t("verifyUi.no");
  return (
    <Card padding="md" className="space-y-4" data-testid="verify-result" data-code={result.code}>
      <ul className="flex flex-col gap-2" aria-label={t("verifyUi.title")}>
        <StatusPill ok={result.genuine} label={t("verifyUi.pillGenuine")} testId="pill-genuine" yes={yes} no={no} />
        <StatusPill ok={result.recomputed} label={t("verifyUi.pillRecomputed")} testId="pill-recomputed" yes={yes} no={no} />
        <StatusPill ok={result.matches} label={t("verifyUi.pillMatches")} testId="pill-matches" yes={yes} no={no} />
      </ul>

      <p className="text-sm text-[var(--color-ink)]" data-testid="verify-message">
        {t(`verifyUi.code_${result.code}` as TranslationKey)}
      </p>

      {result.items.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-bold text-[var(--color-ink)]">{t("verifyUi.itemsTitle")}</h2>
          <ul className="divide-y divide-[var(--color-border)] text-sm">
            {result.items.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 py-2" data-testid={`verify-item-${item.id}`}>
                <span className="min-w-0">
                  <span className="block font-medium text-[var(--color-ink)] break-words">{item.name}</span>
                  <span className="block text-xs text-[var(--color-muted)]">
                    {item.id} · {t("verifyUi.itemQty", { qty: item.qty })}
                  </span>
                </span>
                <span className="font-semibold text-[var(--color-ink)] whitespace-nowrap">{formatINR(item.monthlyInr)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.monthlyTotalInr !== null && (
        <div className="flex items-baseline justify-between gap-3 border-t border-[var(--color-border)] pt-3">
          <span className="text-xs text-[var(--color-muted)]">{t("verifyUi.totalLabel")}</span>
          <span className="text-xl font-extrabold text-[var(--color-ink)] whitespace-nowrap" data-testid="verify-total">
            {formatINR(result.monthlyTotalInr)}
          </span>
        </div>
      )}

      {result.ruleCodes.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-bold text-[var(--color-ink)]">{t("verifyUi.rulesTitle")}</h2>
          <ul className="flex flex-wrap gap-2" data-testid="verify-rules">
            {result.ruleCodes.map((code) => (
              <li key={code}>
                <Link
                  href={getRule(code) ? `/trust#rule-${code}` : "/trust#rules"}
                  className="inline-flex items-center min-h-[44px] rounded-full border border-[var(--color-border)] px-3 font-mono text-xs text-[var(--color-ink)] hover:border-[var(--color-brand)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-brand)]"
                  title={getRule(code)?.title}
                >
                  {code}
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/trust#rules" className="text-xs underline text-[var(--color-muted)] hover:text-[var(--color-brand)]">
            {t("verifyUi.rulesLink")}
          </Link>
        </div>
      )}

      {result.expiresAt && (
        <p className="text-[11px] text-[var(--color-muted)]" data-testid="verify-expires">
          {t("verifyUi.expiresAt", {
            time: new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(result.expiresAt)),
          })}
        </p>
      )}
    </Card>
  );
}
