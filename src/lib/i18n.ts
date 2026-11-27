import enJson from "@/i18n/en.json";
import { flatten } from "./locales/flatten";

export type Locale = "en" | "hi" | "pa";

export const LOCALES: Locale[] = ["en", "hi", "pa"];

export const LOCALE_LABELS: Record<Locale, string> = {
  en: "EN",
  hi: "हिन्दी",
  pa: "ਪੰਜਾਬੀ",
};

const flatEn = flatten(enJson as Record<string, unknown>);

const legacyEn: Record<string, string> = {
  "nav.journey": "Start Journey",
  "nav.whatsapp": "WhatsApp",
  "nav.impact": "Impact",
  "nav.console": "Console",
  "nav.trust": "Privacy",
  "banner.text": "Demo with synthetic data. Please do not type real personal or business details.",
  "step.gstin": "Business ID",
  "step.advisor": "Sathi Advises",
  "step.quote": "Your Price",
  "step.kyc": "Smart KYC",
  "step.tracker": "Order Tracker",
  "step.gstin.time": "Under 1 min",
  "step.advisor.time": "~3 min",
  "step.quote.time": "~5 min",
  "step.kyc.time": "~10 min",
  "step.tracker.time": "Live in 5–8 days",
  "pill.valid": "Valid",
  "pill.incomplete": "Incomplete",
  "pill.needs_confirmation": "Needs confirmation",
  "pill.failed": "Failed",
  "pill.human_review": "Human review",
  "pill.simulated": "Simulated",
  "landing.headline": "7 in 100 leads become customers.",
  "landing.sub": "Sathi helps small businesses order a telecom bundle in one sitting.",
  "landing.cta": "Start in Hindi or English",
  "landing.leaks": "Where leads drop today",
  "landing.leak.visits": "Missed visits",
  "landing.leak.quotes": "Slow quotes",
  "landing.leak.kyc": "KYC paperwork",
  "general.talk_to_person": "Talk to a person",
  "general.simulated": "Simulated",
  "general.loading": "Loading…",
  "general.error": "Something went wrong.",
  "general.try_again": "Try again",
  "general.no_data": "No data yet.",
  "general.rupee": "₹",
  "general.per_month": "/month",
  "general.setup_fee": "Setup fee",
  "general.contract": "contract",
  "general.months": "months",
};

/** English ships with every page. Hindi and Punjabi stay empty until loadLocale fills them. */
export const translations: Record<Locale, Record<string, string>> = {
  en: { ...legacyEn, ...flatEn },
  hi: {},
  pa: {},
};

const loaders: Record<Exclude<Locale, "en">, () => Promise<{ default: Record<string, string> }>> = {
  hi: () => import("./locales/hi"),
  pa: () => import("./locales/pa"),
};

export const isLocaleLoaded = (locale: Locale): boolean => locale === "en" || Object.keys(translations[locale]).length > 0;

export async function loadLocale(locale: Locale): Promise<void> {
  if (locale === "en" || isLocaleLoaded(locale)) return;
  Object.assign(translations[locale], (await loaders[locale]()).default);
}

export type TranslationKey = string;

export function t(locale: Locale, key: TranslationKey, params?: Record<string, string | number>): string {
  let val = translations[locale]?.[key] ?? translations.en?.[key] ?? key;
  if (params) {
    for (const [pk, pv] of Object.entries(params)) {
      val = val.replaceAll(`{${pk}}`, String(pv));
    }
  }
  return val;
}
