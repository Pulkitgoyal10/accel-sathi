"use client";

import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { isLocaleLoaded, loadLocale, t, type TranslationKey } from "@/lib/i18n";

interface LocaleContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  setLocale: () => undefined,
  t: (key) => key,
});

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setShown] = useState<Locale>("en");
  const wanted = useRef<Locale>("en");

  // The screen changes language once its words have arrived. The latest choice wins, and if the
  // download fails the current language stays.
  const setLocale = useCallback((next: Locale) => {
    wanted.current = next;
    if (isLocaleLoaded(next)) return setShown(next);
    void loadLocale(next)
      .then(() => {
        if (wanted.current === next) setShown(next);
      })
      .catch(() => undefined);
  }, []);

  const translate = (key: TranslationKey, params?: Record<string, string | number>) => t(locale, key, params);
  return (
    <LocaleContext.Provider value={{ locale, setLocale, t: translate }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}
