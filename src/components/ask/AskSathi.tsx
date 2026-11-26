"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { MessageCircle, Mic, MicOff, Send } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { useCart } from "@/components/cart/useCart";
import { useLocale } from "@/context/LocaleContext";
import { AGENT_MAX_CHARS, agentResponseSchema, type AgentContext } from "@/lib/agentContract";
import { currentCartProfile } from "@/lib/cartClient";
import { startJourneyWithPicks } from "@/lib/browsePick";
import { sanitizeVoiceTranscript, speechLang } from "@/domain/voice";
import type { TranslationKey } from "@/lib/i18n";
import { AskReply, type ReplyHandlers } from "./AskReply";
import { ASK_OPEN_EVENT, contextForPath, readChat, toRequest, writeChat, type AskOpenDetail, type ChatEntry } from "./askStore";

interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}

function recognitionClass(): (new () => Recognition) | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/** The business answers already given in this tab, in the agent's shape. */
function tabProfile(): AgentContext["profile"] {
  const p = currentCartProfile();
  if (!p) return undefined;
  const segment = (["micro", "prof", "multi", "mfg"] as const).find((s) => s === p.segment);
  return {
    ...(segment ? { segment } : {}),
    ...(p.employeeCount ? { employees: p.employeeCount } : {}),
    ...(p.numSites ? { sites: p.numSites } : {}),
    ...(p.cityTier === 1 || p.cityTier === 2 ? { cityTier: p.cityTier } : {}),
    ...(typeof p.hasGstin === "boolean" ? { hasGstin: p.hasGstin } : {}),
  };
}

const STARTERS: TranslationKey[] = ["ask.starterPlan", "ask.starterKyc", "ask.starterOrder"];

/** The Ask Sathi sheet, mounted once. The desktop button is here; phones use the tab bar. */
export function AskSathi() {
  const { t, locale } = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const { change } = useCart();
  const [open, setOpen] = useState(false);
  const [chat, setChat] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [listening, setListening] = useState(false);
  const [micSupported, setMicSupported] = useState(false);
  const pageContext = useRef<AgentContext>({});
  const chatRef = useRef<ChatEntry[]>([]);
  const busyRef = useRef(false);
  const recognition = useRef<Recognition | null>(null);
  const end = useRef<HTMLDivElement>(null);

  const update = useCallback((next: ChatEntry[]) => {
    chatRef.current = next;
    setChat(next);
    writeChat(next);
  }, []);

  useEffect(() => {
    chatRef.current = readChat();
    setChat(chatRef.current);
    setMicSupported(Boolean(recognitionClass()));
  }, []);

  const ask = useCallback(
    async (text: string) => {
      const question = text.trim().slice(0, AGENT_MAX_CHARS);
      if (!question || busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setError(false);
      setInput("");
      const asked: ChatEntry[] = [...chatRef.current, { role: "user", text: question }];
      update(asked);
      try {
        const profile = tabProfile();
        const res = await fetch("/api/agent", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(toRequest(asked, locale, { ...pageContext.current, ...(profile ? { profile } : {}) })),
        });
        const answer = agentResponseSchema.parse(await res.json());
        update([...asked, { role: "assistant", text: answer.reply.slice(0, AGENT_MAX_CHARS), answer }]);
      } catch {
        // The question goes back in the box so it can be sent again.
        update(asked.slice(0, -1));
        setInput(question);
        setError(true);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [locale, update]
  );

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<AskOpenDetail>).detail ?? {};
      pageContext.current = { ...contextForPath(window.location.pathname), ...detail.context };
      setOpen(true);
      if (detail.prefill) setInput(detail.prefill);
      if (detail.send) void ask(detail.send);
    };
    window.addEventListener(ASK_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(ASK_OPEN_EVENT, onOpen);
  }, [ask]);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (open) end.current?.scrollIntoView?.({ block: "end" });
  }, [chat, busy, open]);
  useEffect(() => {
    if (!open) {
      recognition.current?.stop();
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    }
  }, [open]);

  function toggleMic() {
    if (listening) return recognition.current?.stop();
    const Speech = recognitionClass();
    if (!Speech) return;
    const r = new Speech();
    r.lang = speechLang(locale);
    r.interimResults = false;
    r.onresult = (e) => setInput(sanitizeVoiceTranscript(e.results[0]?.[0]?.transcript ?? "").slice(0, AGENT_MAX_CHARS));
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    recognition.current = r;
    setListening(true);
    r.start();
  }

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };
  const handlers: ReplyHandlers = {
    view: (id) => go(`/products/${id}`),
    add: (card) => change({ op: "add", productId: card.productId, productName: card.name }),
    openQuote: (products) => {
      startJourneyWithPicks(products);
      // The journey reads the picks when it mounts; already there, it must mount again.
      if (pathname === "/journey") window.location.reload();
      else go("/journey");
    },
    openOrder: (id) => go(`/order/${id}`),
    signIn: () => go("/account"),
    handoff: () => void ask(t("ask.talkToPerson")),
    navigate: () => setOpen(false),
  };

  const last = [...chat].reverse().find((e) => e.role === "assistant");
  const suggestions = last?.role === "assistant" ? last.answer.suggestions : STARTERS.map((k) => t(k));

  return (
    <>
      {pathname !== "/whatsapp" && (
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent<AskOpenDetail>(ASK_OPEN_EVENT, { detail: {} }))}
          className="fixed bottom-6 right-6 z-40 hidden min-h-[48px] items-center gap-2 rounded-full bg-[var(--color-brand)] px-5 text-sm font-bold text-white shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand)] md:inline-flex"
          data-testid="ask-fab"
        >
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
          {t("tabbar.ask")}
        </button>
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" title={t("tabbar.ask")} closeLabel={t("tabbar.close")} className="h-[85dvh] overflow-hidden">
          <p className="text-xs text-[var(--color-muted)]">{t("ask.note")}</p>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto" role="log" aria-live="polite" data-testid="ask-log">
            {chat.length === 0 && <p className="text-sm text-[var(--color-muted)]">{t("ask.empty")}</p>}
            {chat.map((entry, i) =>
              entry.role === "user" ? (
                <p
                  key={i}
                  className="ml-auto w-fit max-w-[85%] whitespace-pre-line break-words rounded-2xl rounded-br-sm bg-[var(--color-ink)] px-3.5 py-2.5 text-sm text-white"
                >
                  {entry.text}
                </p>
              ) : (
                <AskReply key={i} answer={entry.answer} on={handlers} />
              )
            )}
            {busy && (
              <p className="w-fit rounded-2xl bg-[var(--color-background)] px-3.5 py-2.5 text-sm text-[var(--color-muted)]" role="status" data-testid="ask-typing">
                <span className="motion-safe:animate-pulse">{t("ask.typing")}</span>
              </p>
            )}
            {error && (
              <p className="text-sm font-semibold text-[#C62828]" role="alert">
                {t("ask.error")}
              </p>
            )}
            <div ref={end} />
          </div>

          {!busy && suggestions.length > 0 && (
            <div className="flex shrink-0 gap-2 overflow-x-auto pb-1" data-testid="ask-suggestions">
              {suggestions.map((s) => (
                <Button key={s} type="button" variant="outline" className="min-h-[44px] shrink-0 text-xs" onClick={() => void ask(s)}>
                  {s}
                </Button>
              ))}
            </div>
          )}

          <form
            className="flex shrink-0 items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(input);
            }}
          >
            <button
              type="button"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--color-border)] text-[var(--color-ink)] disabled:opacity-40"
              onClick={toggleMic}
              disabled={!micSupported}
              aria-pressed={listening}
              aria-label={listening ? t("ask.micStop") : t("ask.micStart")}
              title={micSupported ? t("ask.micStart") : t("ask.voiceUnsupported")}
              data-testid="ask-mic"
            >
              {listening ? <MicOff className="h-5 w-5 text-[var(--color-brand)]" aria-hidden="true" /> : <Mic className="h-5 w-5" aria-hidden="true" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={AGENT_MAX_CHARS}
              placeholder={t("ask.placeholder")}
              aria-label={t("ask.placeholder")}
              enterKeyHint="send"
              autoComplete="off"
              className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--color-border)] bg-white px-3 text-base text-[var(--color-ink)] focus:border-[var(--color-brand)] focus:outline-none focus:ring-1 focus:ring-[var(--color-brand)]"
              data-testid="ask-input"
            />
            <Button type="submit" className="h-11 w-11 shrink-0 p-0" disabled={busy || !input.trim()} aria-label={t("ask.send")}>
              <Send className="h-5 w-5" aria-hidden="true" />
            </Button>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}
