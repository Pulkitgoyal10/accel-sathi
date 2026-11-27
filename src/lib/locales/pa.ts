/** Loaded only when this language is chosen (see loadLocale in src/lib/i18n.ts). */
import json from "@/i18n/pa.json";
import { flatten } from "./flatten";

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

const strings: Record<string, string> = { ...legacyPa, ...flatten(json as Record<string, unknown>) };
export default strings;
