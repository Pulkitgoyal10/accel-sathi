"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { ArrowLeft, MoreVertical } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useLocale } from "@/context/LocaleContext";
import { NAV_BACK_EVENT, NAV_START_OVER_EVENT } from "@/lib/journeyStorage";

/**
 * Journey-only header controls (E1): a 44 px back arrow and an overflow menu with "Start over".
 * They send window events to the journey page, which owns the step and the saved state.
 */
export function JourneyBackButton() {
  const pathname = usePathname();
  const { t } = useLocale();
  if (pathname !== "/journey") return null;
  return (
    <button
      type="button"
      data-testid="header-back"
      aria-label={t("journeyNav.back")}
      onClick={() => window.dispatchEvent(new Event(NAV_BACK_EVENT))}
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--color-ink)] hover:bg-[var(--color-bg)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand)]"
    >
      <ArrowLeft className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}

export function JourneyOverflowMenu() {
  const pathname = usePathname();
  const { t } = useLocale();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  if (pathname !== "/journey") return null;

  return (
    <>
      <div className="relative">
        <button
          type="button"
          data-testid="journey-overflow"
          aria-label={t("journeyNav.startOver")}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={() => setMenuOpen((o) => !o)}
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-bg)] transition-colors"
        >
          <MoreVertical className="h-5 w-5" aria-hidden="true" />
        </button>
        {menuOpen && (
          <div
            role="menu"
            className="absolute right-0 top-12 z-40 min-w-[180px] rounded-xl border border-[var(--color-border)] bg-white p-1 shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                setConfirmOpen(true);
              }}
              className="flex min-h-[44px] w-full items-center rounded-lg px-3 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-bg)]"
            >
              {t("journeyNav.startOver")}
            </button>
          </div>
        )}
      </div>

      {/* On document.body: inside the header's stacking layer, bottom bars would cover its buttons. */}
      {confirmOpen && createPortal(
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" role="presentation">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="start-over-title"
            className="w-full max-w-md rounded-t-2xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:rounded-2xl"
          >
            <h2 id="start-over-title" className="text-base font-bold text-[var(--color-ink)]">
              {t("journeyNav.startOverTitle")}
            </h2>
            <p className="mt-2 text-sm text-[var(--color-muted)]">{t("journeyNav.startOverBody")}</p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
              <Button
                type="button"
                variant="primary"
                size="lg"
                data-testid="start-over-confirm"
                className="min-h-[48px] w-full sm:w-auto"
                onClick={() => {
                  setConfirmOpen(false);
                  window.dispatchEvent(new Event(NAV_START_OVER_EVENT));
                }}
              >
                {t("journeyNav.startOverConfirm")}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                autoFocus
                className="min-h-[48px] w-full sm:w-auto"
                onClick={() => setConfirmOpen(false)}
              >
                {t("journeyNav.cancel")}
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
