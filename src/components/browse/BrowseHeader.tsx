"use client";

import React from "react";
import { Pill } from "@/components/ui/Pill";
import { useLocale } from "@/context/LocaleContext";

export function BrowseHeader() {
  const { t } = useLocale();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Pill variant="valid">{t("browse.noGstin")}</Pill>
      </div>
      <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-ink)]">{t("browse.title")}</h1>
      <p className="text-sm text-[var(--color-muted)] max-w-2xl leading-relaxed">{t("browse.intro")}</p>
    </div>
  );
}
