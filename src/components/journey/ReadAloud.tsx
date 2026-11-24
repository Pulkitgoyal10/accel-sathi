"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, Square } from "lucide-react";
import { useLocale } from "@/context/LocaleContext";
import { speechLang } from "@/domain/voice";

interface ReadAloudProps {
  /** The monthly total exactly as it is shown on screen (already formatted). */
  total: string;
  /** Item names exactly as they are shown on screen. */
  items: string[];
}

/** Finds a voice for the language prefix ("hi" for "hi-IN"); null when the phone has none. */
function findVoice(synth: SpeechSynthesis, lang: string): SpeechSynthesisVoice | null {
  const prefix = lang.split("-")[0].toLowerCase();
  const voices = synth.getVoices?.() ?? [];
  return voices.find((v) => v.lang.toLowerCase().replace("_", "-").startsWith(prefix)) ?? null;
}

/**
 * "Listen" on the receipt: the browser's own speech synthesis reads one templated sentence
 * built from i18n keys and the numbers already on screen. No AI, no new number, and no
 * network call from our code. Hidden when the browser has no voice for the language.
 */
export function ReadAloud({ total, items }: ReadAloudProps) {
  const { locale, t } = useLocale();
  const lang = speechLang(locale);
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const startedRef = useRef(false);

  // Find a voice for this language; voices can load after first paint ("voiceschanged").
  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      setVoice(null);
      return;
    }
    const synth = window.speechSynthesis;
    const update = () => setVoice(findVoice(synth, lang));
    update();
    synth.addEventListener?.("voiceschanged", update);
    return () => synth.removeEventListener?.("voiceschanged", update);
  }, [lang]);

  const stop = useCallback(() => {
    if (typeof window !== "undefined" && window.speechSynthesis && startedRef.current) {
      window.speechSynthesis.cancel();
    }
    startedRef.current = false;
    setSpeaking(false);
  }, []);

  // Stop speaking when the receipt unmounts or the language changes.
  useEffect(() => stop, [stop, lang]);

  if (!voice) return null;

  function handleClick() {
    if (speaking) {
      stop();
      return;
    }
    const synth = window.speechSynthesis;
    const text = t("quoteUi.listenSentence", { total, items: items.join(", ") });
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    if (voice) utterance.voice = voice;
    utterance.onend = () => {
      startedRef.current = false;
      setSpeaking(false);
    };
    utterance.onerror = utterance.onend;
    synth.cancel();
    startedRef.current = true;
    setSpeaking(true);
    synth.speak(utterance);
  }

  return (
    <div className="mt-2" data-testid="read-aloud">
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={speaking}
        aria-label={speaking ? t("quoteUi.listenStopAria") : t("quoteUi.listenAria")}
        data-testid="read-aloud-button"
        className="min-h-[44px] min-w-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-brand)] bg-white px-3 text-sm font-semibold text-[var(--color-brand)] hover:bg-[var(--color-brand-tint)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand)]"
      >
        {speaking ? <Square className="w-4 h-4" aria-hidden="true" /> : <Volume2 className="w-4 h-4" aria-hidden="true" />}
        <span>{speaking ? t("quoteUi.listenStop") : t("quoteUi.listen")}</span>
      </button>
      <p className="mt-1 text-[11px] text-[var(--color-muted)] leading-normal">{t("quoteUi.listenCaption")}</p>
    </div>
  );
}
