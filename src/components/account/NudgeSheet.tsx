"use client";

/**
 * A nudge: a small bottom sheet that never blocks. No overlay and no focus trap, so the page
 * underneath keeps working; Escape, the close button and "Not now" all dismiss it.
 */
import React, { useEffect, useRef } from "react";
import { Bookmark, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useLocale } from "@/context/LocaleContext";

/** Rules the app has words for. A rule it does not know is not shown. */
export const SHEET_NUDGES = ["save_after_quote", "save_custom_bundle", "save_kyc_progress"] as const;
export type SheetNudgeId = (typeof SHEET_NUDGES)[number];
export const isSheetNudge = (id: string): id is SheetNudgeId => (SHEET_NUDGES as readonly string[]).includes(id);

interface NudgeSheetProps {
  id: SheetNudgeId;
  onSignIn: () => void;
  onDismiss: () => void;
}

export function NudgeSheet({ id, onSignIn, onDismiss }: NudgeSheetProps) {
  const { t } = useLocale();
  const panel = useRef<HTMLDivElement>(null);

  // Never blocks: the page gets as much extra room at its end as the panel is tall, so anything
  // underneath can be scrolled above it. Pages read the room from --nudge-space.
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const root = document.documentElement;
    const reserve = () => root.style.setProperty("--nudge-space", `${el.offsetHeight + 16}px`);
    reserve();
    // The height changes with the language and the screen width.
    const watcher = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(reserve);
    watcher?.observe(el);
    return () => {
      watcher?.disconnect();
      root.style.removeProperty("--nudge-space");
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onDismiss();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="false"
      aria-labelledby="nudge-title"
      data-testid="nudge-sheet"
      data-nudge={id}
      // On phones it sits above the sticky button and the tab bar, so neither is covered.
      className="animate-fade-in fixed inset-x-2 bottom-[calc(var(--tabbar-h)+var(--sticky-cta-height,5rem)+0.5rem)] z-[45] mx-auto max-w-md rounded-[var(--radius-card)] border border-[var(--color-border)] bg-white p-4 shadow-2xl md:inset-x-auto md:bottom-4 md:right-4"
    >
      <div className="flex items-start justify-between gap-2">
        <p id="nudge-title" className="flex items-center gap-2 text-base font-bold text-[var(--color-ink)]">
          <Bookmark className="h-5 w-5 shrink-0 text-[var(--color-brand)]" aria-hidden="true" />
          {t(`nudge.${id}_title`)}
        </p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t("signIn.close")}
          className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--color-muted)]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted)]">{t(`nudge.${id}_body`)}</p>
      <div className="mt-3 flex gap-2">
        <Button type="button" className="min-h-[44px] flex-1 text-sm" onClick={onSignIn}>
          {t("nudge.signIn")}
        </Button>
        <Button type="button" variant="outline" className="min-h-[44px] text-sm" onClick={onDismiss}>
          {t("nudge.later")}
        </Button>
      </div>
    </div>
  );
}
