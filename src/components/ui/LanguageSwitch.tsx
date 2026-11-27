"use client";
import { useLocale } from "@/context/LocaleContext";
import type { Locale } from "@/lib/i18n";
import { LOCALE_LABELS, LOCALES } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface LanguageSwitchProps {
  className?: string;
}

export function LanguageSwitch({ className }: LanguageSwitchProps) {
  const { locale, setLocale } = useLocale();

  return (
    <div
      className={cn(
        "flex items-center rounded-[var(--radius-btn)] border border-[var(--color-border)] overflow-hidden",
        className
      )}
      role="group"
      aria-label="Language selection"
    >
      {LOCALES.map((l: Locale) => (
        <button
          key={l}
          onClick={() => setLocale(l)}
          className={cn(
            "lang-label px-3 py-1.5 text-sm font-medium transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center",
            locale === l
              ? "bg-[var(--color-brand)] text-white"
              : "bg-transparent text-[var(--color-muted)] hover:bg-[var(--color-bg)]"
          )}
          aria-pressed={locale === l}
          lang={l}
        >
          {LOCALE_LABELS[l]}
        </button>
      ))}
    </div>
  );
}
