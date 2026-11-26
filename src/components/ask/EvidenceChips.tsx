"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { useLocale } from "@/context/LocaleContext";
import type { AgentEvidence } from "@/lib/agentContract";
import type { TranslationKey } from "@/lib/i18n";

const chip =
  "inline-flex min-h-[44px] max-w-full items-center gap-1 rounded-full border border-[var(--color-border)] bg-white px-3 py-1 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brand)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-brand)]";

/** Where each answer came from. Prices link to /verify, rules to their row on /trust. */
export function EvidenceChips({ evidence, onNavigate }: { evidence: AgentEvidence[]; onNavigate?: () => void }) {
  const { t } = useLocale();
  if (evidence.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={t("ask.evidenceLabel")} data-testid="ask-evidence">
      {evidence.map((e, i) => {
        const label = [t(`ask.tool.${e.tool}` as TranslationKey), e.traceId ? t("ask.trace", { id: e.traceId.slice(0, 8) }) : null]
          .filter(Boolean)
          .join(" · ");
        const rules = e.ruleIds ?? [];
        const href =
          e.tool === "build_quote"
            ? "/verify"
            : rules[0]
              ? `/trust#rule-${rules[0]}`
              : e.tool === "track_order"
                ? "/account"
                : e.tool === "start_handoff"
                  ? "/trust"
                  : "/products";
        return (
          <li key={`${e.tool}-${i}`} className="flex max-w-full flex-wrap gap-1.5">
            <Link href={href} className={chip} title={e.summary} data-testid={`ask-chip-${e.tool}`} onClick={onNavigate}>
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#12805C]" aria-hidden="true" />
              <span className="truncate">{label}</span>
            </Link>
            {rules.slice(0, 3).map((id) => (
              <Link key={id} href={`/trust#rule-${id}`} className={chip} data-testid={`ask-rule-${id}`} onClick={onNavigate}>
                {id}
              </Link>
            ))}
          </li>
        );
      })}
    </ul>
  );
}
