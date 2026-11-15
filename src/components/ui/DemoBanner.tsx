// src/components/ui/DemoBanner.tsx
import { useLocale } from "@/context/LocaleContext";

export function DemoBanner() {
  const { t } = useLocale();
  return (
    <div
      role="banner"
      aria-label="Demo notice"
      className="w-full bg-[var(--color-brand)] text-white text-center px-4 py-2 text-xs font-medium leading-snug z-50 relative"
    >
      {t("banner.text")}
    </div>
  );
}
