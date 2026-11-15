import enJson from "@/i18n/en.json";
import hiJson from "@/i18n/hi.json";
import paJson from "@/i18n/pa.json";

export type Locale = "en" | "hi" | "pa";

export const LOCALES: Locale[] = ["en", "hi", "pa"];

export const LOCALE_LABELS: Record<Locale, string> = {
  en: "EN",
  hi: "हिन्दी",
  pa: "ਪੰਜਾਬੀ",
};

function flatten(obj: Record<string, unknown>, prefix = ""): Record<string, string> {
  const res: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "object" && v !== null && !Array.isArray(v)) {
      Object.assign(res, flatten(v as Record<string, unknown>, full));
    } else if (typeof v === "string") {
      res[full] = v;
    }
  }
  return res;
}

const flatEn = flatten(enJson as Record<string, unknown>);
const flatHi = flatten(hiJson as Record<string, unknown>);
const flatPa = flatten(paJson as Record<string, unknown>);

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

const legacyHi: Record<string, string> = {
  "nav.journey": "यात्रा शुरू करें",
  "nav.whatsapp": "व्हाट्सएप",
  "nav.impact": "प्रभाव",
  "nav.console": "कंसोल",
  "nav.trust": "गोपनीयता",
  "banner.text": "यह डेमो काल्पनिक डेटा के साथ है। कृपया वास्तविक व्यक्तिगत या व्यावसायिक विवरण न टाइप करें।",
  "step.gstin": "व्यापार पहचान",
  "step.advisor": "साथी की सलाह",
  "step.quote": "आपकी कीमत",
  "step.kyc": "स्मार्ट केवाईसी",
  "step.tracker": "ऑर्डर ट्रैकर",
  "step.gstin.time": "1 मिनट से कम",
  "step.advisor.time": "~3 मिनट",
  "step.quote.time": "~5 मिनट",
  "step.kyc.time": "~10 मिनट",
  "step.tracker.time": "5–8 दिनों में लाइव",
  "pill.valid": "मान्य",
  "pill.incomplete": "अधूरा",
  "pill.needs_confirmation": "पुष्टि जरूरी",
  "pill.failed": "असफल",
  "pill.human_review": "समीक्षा जारी",
  "pill.simulated": "सिम्युलेटेड",
  "landing.headline": "100 में से सिर्फ 7 लीड ग्राहक बनती हैं।",
  "landing.sub": "साथी छोटे व्यवसायों को एक ही बैठक में टेलीकॉम बंडल ऑर्डर करने में मदद करता है।",
  "landing.cta": "हिंदी या अंग्रेजी में शुरू करें",
  "landing.leaks": "लीड कहाँ छूटती हैं",
  "landing.leak.visits": "छूटी हुई विज़िट",
  "landing.leak.quotes": "धीमी कोटेशन",
  "landing.leak.kyc": "केवाईसी कागजी कार्रवाई",
  "general.talk_to_person": "सलाहकार से बात करें",
  "general.simulated": "सिम्युलेटेड",
  "general.loading": "लोड हो रहा है…",
  "general.error": "कुछ गलत हो गया।",
  "general.try_again": "फिर से कोशिश करें",
  "general.no_data": "अभी कोई डेटा नहीं है।",
  "general.rupee": "₹",
  "general.per_month": "/महीना",
  "general.setup_fee": "सेटअप शुल्क",
  "general.contract": "अनुबंध",
  "general.months": "महीने",
};

const legacyPa: Record<string, string> = {
  "nav.journey": "ਸਫ਼ਰ ਸ਼ੁਰੂ ਕਰੋ",
  "nav.whatsapp": "ਵਟਸਐਪ",
  "nav.impact": "ਪ੍ਰਭਾਵ",
  "nav.console": "ਕੰਸੋਲ",
  "nav.trust": "ਗੋਪਨੀਯਤਾ",
  "banner.text": "ਇਹ ਡੈਮੋ ਕਾਲਪਨਿਕ ਡੇਟਾ ਨਾਲ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਅਸਲ ਨਿੱਜੀ ਜਾਂ ਵਪਾਰਕ ਵੇਰਵੇ ਨਾ ਟਾਈਪ ਕਰੋ।",
  "step.gstin": "ਕਾਰੋਬਾਰ ਪਛਾਣ",
  "step.advisor": "ਸਾਥੀ ਦੀ ਸਲਾਹ",
  "step.quote": "ਤੁਹਾਡੀ ਕੀਮਤ",
  "step.kyc": "ਸਮਾਰਟ KYC",
  "step.tracker": "ਆਰਡਰ ਟਰੈਕਰ",
  "step.gstin.time": "1 ਮਿੰਟ ਤੋਂ ਘੱਟ",
  "step.advisor.time": "~3 ਮਿੰਟ",
  "step.quote.time": "~5 ਮਿੰਟ",
  "step.kyc.time": "~10 ਮਿੰਟ",
  "step.tracker.time": "5–8 ਦਿਨਾਂ ਵਿੱਚ ਲਾਈਵ",
  "pill.valid": "ਮਾਨਯੋਗ",
  "pill.incomplete": "ਅਧੂਰਾ",
  "pill.needs_confirmation": "ਪੁਸ਼ਟੀ ਜ਼ਰੂਰੀ",
  "pill.failed": "ਅਸਫਲ",
  "pill.human_review": "ਮਨੁੱਖੀ ਸਮੀਖਿਆ",
  "pill.simulated": "ਸਿਮੂਲੇਟਡ",
  "landing.headline": "100 ਵਿੱਚੋਂ 7 ਲੀਡ ਗਾਹਕ ਬਣਦੇ ਹਨ।",
  "landing.sub": "ਸਾਥੀ ਛੋਟੇ ਕਾਰੋਬਾਰਾਂ ਨੂੰ ਇੱਕ ਬੈਠਕ ਵਿੱਚ ਟੈਲੀਕਾਮ ਬੰਡਲ ਆਰਡਰ ਕਰਨ ਵਿੱਚ ਮਦਦ ਕਰਦਾ ਹੈ।",
  "landing.cta": "ਪੰਜਾਬੀ ਜਾਂ ਅੰਗਰੇਜ਼ੀ ਵਿੱਚ ਸ਼ੁਰੂ ਕਰੋ",
  "landing.leaks": "ਲੀਡ ਕਿੱਥੇ ਖੁੰਝਦੀਆਂ ਹਨ",
  "landing.leak.visits": "ਖੁੰਝੀਆਂ ਮੁਲਾਕਾਤਾਂ",
  "landing.leak.quotes": "ਹੌਲੀ ਕੋਟੇਸ਼ਨ",
  "landing.leak.kyc": "KYC ਕਾਗਜ਼ੀ ਕਾਰਵਾਈ",
  "general.talk_to_person": "ਕਿਸੇ ਨਾਲ ਗੱਲ ਕਰੋ",
  "general.simulated": "ਸਿਮੂਲੇਟਡ",
  "general.loading": "ਲੋਡ ਹੋ ਰਿਹਾ ਹੈ…",
  "general.error": "ਕੁਝ ਗਲਤ ਹੋ ਗਿਆ।",
  "general.try_again": "ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ",
  "general.no_data": "ਅਜੇ ਕੋਈ ਡੇਟਾ ਨਹੀਂ।",
  "general.rupee": "₹",
  "general.per_month": "/ਮਹੀਨਾ",
  "general.setup_fee": "ਸੈੱਟਅੱਪ ਫੀਸ",
  "general.contract": "ਕੰਟਰੈਕਟ",
  "general.months": "ਮਹੀਨੇ",
};

export const translations: Record<Locale, Record<string, string>> = {
  en: { ...legacyEn, ...flatEn },
  hi: { ...legacyHi, ...flatHi },
  pa: { ...legacyPa, ...flatPa },
};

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
