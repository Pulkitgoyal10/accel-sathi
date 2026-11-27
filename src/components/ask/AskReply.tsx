"use client";

import { Volume2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useLocale } from "@/context/LocaleContext";
import type { AgentAction, AgentCard, AgentResponse } from "@/lib/agentContract";
import { speechLang } from "@/domain/voice";
import { unitKey } from "@/components/products/labels";
import type { TranslationKey } from "@/lib/i18n";
import { EvidenceChips } from "./EvidenceChips";

export interface ReplyHandlers {
  view: (productId: string) => void;
  add: (card: { productId: string; name: string }) => void;
  openQuote: (products: { productId: string; productName: string }[]) => void;
  openOrder: (orderId: string) => void;
  signIn: () => void;
  handoff: () => void;
  navigate: () => void;
}

function speak(text: string, lang: string) {
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  synth.speak(utterance);
}

/** One answer: text, product cards, evidence and the buttons the user may tap. */
export function AskReply({ answer, on }: { answer: AgentResponse; on: ReplyHandlers }) {
  const { t, locale } = useLocale();
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  const nameOf = (id: string) => answer.cards.find((c) => c.productId === id)?.name ?? id;
  const cardActions = (card: AgentCard) => (
    <div className="mt-2 flex flex-wrap gap-2">
      <Button type="button" variant="outline" className="min-h-[44px] text-xs" onClick={() => on.view(card.productId)}>
        {t("ask.viewProduct")}
      </Button>
      <Button type="button" className="min-h-[44px] text-xs" onClick={() => on.add({ productId: card.productId, name: card.name })}>
        {t("ask.addToBundle")}
      </Button>
    </div>
  );
  // Product buttons sit on the cards; the rest get their own row.
  const others = answer.actions.filter((a) => a.type !== "view_product" && a.type !== "add_to_bundle");
  const button = (a: AgentAction) => {
    switch (a.type) {
      case "open_quote":
        return [t("ask.openQuote"), () => on.openQuote(a.productIds.map((id) => ({ productId: id, productName: nameOf(id) })))] as const;
      case "open_order":
        return [t("ask.openOrder"), () => on.openOrder(a.orderId)] as const;
      case "sign_in":
        return [t("ask.signIn"), on.signIn] as const;
      case "handoff":
        return [t("ask.talkToPerson"), on.handoff] as const;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-2" data-testid="ask-reply" data-refusal={answer.refusal ?? ""}>
      <div
        className={`rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-sm leading-relaxed text-[var(--color-ink)] ${
          answer.refusal ? "border border-[#B7791F] bg-[#FFF8EB]" : "bg-[var(--color-background)]"
        }`}
      >
        <p className="whitespace-pre-line break-words">{answer.reply}</p>
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[var(--color-muted)]">
            {answer.source === "ai" ? t("common.sourceAi") : t("common.sourceTemplate")}
          </span>
          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--color-muted)] disabled:opacity-40"
            aria-label={t("ask.readAloud")}
            title={canSpeak ? t("ask.readAloud") : t("ask.voiceUnsupported")}
            disabled={!canSpeak}
            onClick={() => speak(answer.reply, speechLang(locale))}
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {answer.cards.map((card) => (
        <div key={card.productId} className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-white p-3" data-testid="ask-card">
          <p className="text-sm font-bold text-[var(--color-ink)]">{card.name}</p>
          <p className="text-xs text-[var(--color-muted)]">
            {t("ask.listPrice", { price: `₹${card.monthlyInr.toLocaleString("en-IN")}`, unit: t(unitKey(card.unit) as TranslationKey) })}
          </p>
          {cardActions(card)}
        </div>
      ))}

      <EvidenceChips evidence={answer.evidence} onNavigate={on.navigate} />

      {others.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {others.map((a) => {
            const b = button(a);
            return b ? (
              <Button key={a.type} type="button" variant="outline" className="min-h-[44px] text-xs" onClick={b[1]} data-testid={`ask-action-${a.type}`}>
                {b[0]}
              </Button>
            ) : null;
          })}
        </div>
      )}
    </div>
  );
}
