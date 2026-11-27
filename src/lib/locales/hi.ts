/** Loaded only when this language is chosen (see loadLocale in src/lib/i18n.ts). */
import json from "@/i18n/hi.json";
import { flatten } from "./flatten";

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

const strings: Record<string, string> = { ...legacyHi, ...flatten(json as Record<string, unknown>) };
export default strings;
