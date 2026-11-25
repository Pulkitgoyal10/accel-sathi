/**
 * Placeholder product content for MongoDB. V2a replaces it with real copy and images.
 * Facts come only from the catalogue (description, unit, install days, contract months, GSTIN rule).
 * No prices, no invented numbers. Hindi and Punjabi strings are template-built and listed in
 * docs/I18N_REVIEW.md for human review.
 */
import { evaluate } from "../../src/domain/eligibility";
import type { Product } from "../../src/domain/catalogue";
import registry from "../../src/server/data/gstin_registry.json";
import type { SegCode } from "./aggregates";
import type { SeedConfig } from "./config";
import { VOLUMES } from "./config";
import { catalogue } from "./pricing";
import { allocate, fakerFor } from "./rng";
import { ownerLabel } from "./words";

type L3 = { en: string; hi: string; pa: string };
const LANGS = ["en", "hi", "pa"] as const;

const BLURB: Record<string, L3> = {
  Connectivity: {
    en: "Reliable connectivity keeps billing, calls and orders running. Pick a speed that matches your staff and your busiest hour.",
    hi: "भरोसेमंद कनेक्टिविटी से बिलिंग, कॉल और ऑर्डर चलते रहते हैं। अपने स्टाफ और सबसे व्यस्त समय के हिसाब से स्पीड चुनें।",
    pa: "ਭਰੋਸੇਯੋਗ ਕਨੈਕਟੀਵਿਟੀ ਨਾਲ ਬਿਲਿੰਗ, ਕਾਲਾਂ ਅਤੇ ਆਰਡਰ ਚੱਲਦੇ ਰਹਿੰਦੇ ਹਨ। ਆਪਣੇ ਸਟਾਫ਼ ਅਤੇ ਸਭ ਤੋਂ ਰੁਝੇਵੇਂ ਵਾਲੇ ਸਮੇਂ ਮੁਤਾਬਕ ਸਪੀਡ ਚੁਣੋ।",
  },
  Communication: {
    en: "Talk to customers on the channels they already use. Every call and message goes out under your business number.",
    hi: "ग्राहकों से उन्हीं माध्यमों पर बात करें जो वे पहले से इस्तेमाल करते हैं। हर कॉल और संदेश आपके कारोबार के नंबर से जाता है।",
    pa: "ਗਾਹਕਾਂ ਨਾਲ ਉਨ੍ਹਾਂ ਮਾਧਿਅਮਾਂ 'ਤੇ ਗੱਲ ਕਰੋ ਜੋ ਉਹ ਪਹਿਲਾਂ ਹੀ ਵਰਤਦੇ ਹਨ। ਹਰ ਕਾਲ ਅਤੇ ਸੁਨੇਹਾ ਤੁਹਾਡੇ ਕਾਰੋਬਾਰ ਦੇ ਨੰਬਰ ਤੋਂ ਜਾਂਦਾ ਹੈ।",
  },
  "Cloud & Productivity": {
    en: "Keep your files, email and billing in one safe place that works from any phone or laptop. Nothing is lost if a device breaks.",
    hi: "अपनी फ़ाइलें, ईमेल और बिलिंग एक सुरक्षित जगह रखें, जो किसी भी फ़ोन या लैपटॉप से चलती है। डिवाइस खराब हो तो भी कुछ नहीं खोता।",
    pa: "ਆਪਣੀਆਂ ਫ਼ਾਈਲਾਂ, ਈਮੇਲ ਅਤੇ ਬਿਲਿੰਗ ਇੱਕ ਸੁਰੱਖਿਅਤ ਥਾਂ ਰੱਖੋ, ਜੋ ਕਿਸੇ ਵੀ ਫ਼ੋਨ ਜਾਂ ਲੈਪਟਾਪ ਤੋਂ ਚੱਲਦੀ ਹੈ। ਡਿਵਾਈਸ ਖ਼ਰਾਬ ਹੋ ਜਾਵੇ ਤਾਂ ਵੀ ਕੁਝ ਨਹੀਂ ਗੁਆਚਦਾ।",
  },
  Security: {
    en: "Protect your network and devices from everyday threats. Managed protection means you do not need an IT team.",
    hi: "रोज़मर्रा के खतरों से अपने नेटवर्क और डिवाइस को बचाएँ। मैनेज्ड सुरक्षा में आपको अलग IT टीम की ज़रूरत नहीं।",
    pa: "ਰੋਜ਼ਮਰ੍ਹਾ ਦੇ ਖ਼ਤਰਿਆਂ ਤੋਂ ਆਪਣੇ ਨੈੱਟਵਰਕ ਅਤੇ ਡਿਵਾਈਸਾਂ ਨੂੰ ਬਚਾਓ। ਮੈਨੇਜਡ ਸੁਰੱਖਿਆ ਨਾਲ ਤੁਹਾਨੂੰ ਵੱਖਰੀ IT ਟੀਮ ਦੀ ਲੋੜ ਨਹੀਂ।",
  },
  "IoT & Physical": {
    en: "See what is happening at your premises from your phone. Cameras and sensors send an alert when something needs attention.",
    hi: "अपने फ़ोन से देखें कि आपके परिसर में क्या हो रहा है। कैमरे और सेंसर ज़रूरत पड़ने पर अलर्ट भेजते हैं।",
    pa: "ਆਪਣੇ ਫ਼ੋਨ ਤੋਂ ਵੇਖੋ ਕਿ ਤੁਹਾਡੇ ਅਹਾਤੇ ਵਿੱਚ ਕੀ ਹੋ ਰਿਹਾ ਹੈ। ਕੈਮਰੇ ਅਤੇ ਸੈਂਸਰ ਲੋੜ ਪੈਣ 'ਤੇ ਅਲਰਟ ਭੇਜਦੇ ਹਨ।",
  },
};

const SEGMENT_NAME: Record<string, L3> = {
  micro: { en: "small shops and service counters", hi: "छोटी दुकानों और सर्विस काउंटर", pa: "ਛੋਟੀਆਂ ਦੁਕਾਨਾਂ ਅਤੇ ਸਰਵਿਸ ਕਾਊਂਟਰ" },
  prof: { en: "clinics and professional offices", hi: "क्लिनिक और प्रोफ़ेशनल दफ़्तर", pa: "ਕਲੀਨਿਕ ਅਤੇ ਪ੍ਰੋਫ਼ੈਸ਼ਨਲ ਦਫ਼ਤਰ" },
  multi: { en: "multi-site businesses", hi: "कई साइट वाले कारोबार", pa: "ਕਈ ਸਾਈਟਾਂ ਵਾਲੇ ਕਾਰੋਬਾਰ" },
  mfg: { en: "small manufacturers", hi: "छोटे निर्माता", pa: "ਛੋਟੇ ਨਿਰਮਾਤਾ" },
};
const join = (lang: (typeof LANGS)[number], parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(", ")} ${lang === "en" ? "and" : lang === "hi" ? "और" : "ਅਤੇ"} ${parts.at(-1)}` : parts[0] ?? "");

const T = {
  headline: (n: string): L3 => ({ en: `${n} for your business`, hi: `${n} — आपके कारोबार के लिए`, pa: `${n} — ਤੁਹਾਡੇ ਕਾਰੋਬਾਰ ਲਈ` }),
  noGstin: { en: "No GSTIN needed", hi: "GSTIN ज़रूरी नहीं", pa: "GSTIN ਦੀ ਲੋੜ ਨਹੀਂ" },
  needsGstin: { en: "A GSTIN is required for this product.", hi: "इस प्रोडक्ट के लिए GSTIN ज़रूरी है।", pa: "ਇਸ ਪ੍ਰੋਡਕਟ ਲਈ GSTIN ਜ਼ਰੂਰੀ ਹੈ।" },
  gstinFree: { en: "No GSTIN is needed for this product, so you can still order without one.", hi: "इस प्रोडक्ट के लिए GSTIN ज़रूरी नहीं है, इसलिए आप उसके बिना भी ऑर्डर कर सकते हैं।", pa: "ਇਸ ਪ੍ਰੋਡਕਟ ਲਈ GSTIN ਦੀ ਲੋੜ ਨਹੀਂ, ਇਸ ਲਈ ਤੁਸੀਂ ਉਸ ਤੋਂ ਬਿਨਾਂ ਵੀ ਆਰਡਰ ਕਰ ਸਕਦੇ ਹੋ।" },
  install: (d: number, m: number): L3 => ({
    en: `Installation usually takes about ${d} days. The minimum contract is ${m} months, and any setup fee is shown separately on your quote.`,
    hi: `इंस्टॉलेशन में आम तौर पर लगभग ${d} दिन लगते हैं। न्यूनतम अनुबंध ${m} महीने का है, और सेटअप शुल्क (अगर हो) आपके कोट में अलग दिखता है।`,
    pa: `ਇੰਸਟਾਲੇਸ਼ਨ ਵਿੱਚ ਆਮ ਤੌਰ 'ਤੇ ਲਗਭਗ ${d} ਦਿਨ ਲੱਗਦੇ ਹਨ। ਘੱਟੋ-ਘੱਟ ਕਰਾਰ ${m} ਮਹੀਨਿਆਂ ਦਾ ਹੈ, ਅਤੇ ਸੈੱਟਅਪ ਫ਼ੀਸ (ਜੇ ਹੋਵੇ) ਤੁਹਾਡੇ ਕੋਟ ਵਿੱਚ ਵੱਖਰੀ ਦਿਸਦੀ ਹੈ।`,
  }),
  transparent: {
    en: "Your quote lists every line with its reason, so you can see exactly what you pay for and why. Prices always come from the live catalogue and our published rules, never from this page.",
    hi: "आपका कोट हर लाइन को उसके कारण के साथ दिखाता है, ताकि आप देख सकें कि आप किस चीज़ के लिए कितना देते हैं। कीमतें हमेशा लाइव कैटलॉग और हमारे नियमों से आती हैं, इस पेज से नहीं।",
    pa: "ਤੁਹਾਡਾ ਕੋਟ ਹਰ ਲਾਈਨ ਨੂੰ ਉਸਦੇ ਕਾਰਨ ਸਮੇਤ ਦਿਖਾਉਂਦਾ ਹੈ, ਤਾਂ ਜੋ ਤੁਸੀਂ ਵੇਖ ਸਕੋ ਕਿ ਕਿਸ ਚੀਜ਼ ਲਈ ਕਿੰਨਾ ਦਿੰਦੇ ਹੋ। ਕੀਮਤਾਂ ਹਮੇਸ਼ਾ ਲਾਈਵ ਕੈਟਾਲਾਗ ਅਤੇ ਸਾਡੇ ਨਿਯਮਾਂ ਤੋਂ ਆਉਂਦੀਆਂ ਹਨ, ਇਸ ਪੇਜ ਤੋਂ ਨਹੀਂ।",
  },
  closing: {
    en: "If something does not fit, change the bundle before you order. Nothing is charged until you confirm.",
    hi: "कुछ ठीक न बैठे तो ऑर्डर से पहले बंडल बदल लें। आपके पुष्टि करने तक कुछ नहीं कटता।",
    pa: "ਜੇ ਕੁਝ ਠੀਕ ਨਾ ਬੈਠੇ ਤਾਂ ਆਰਡਰ ਤੋਂ ਪਹਿਲਾਂ ਬੰਡਲ ਬਦਲ ਲਓ। ਤੁਹਾਡੇ ਪੁਸ਼ਟੀ ਕਰਨ ਤੱਕ ਕੁਝ ਨਹੀਂ ਕੱਟਿਆ ਜਾਂਦਾ।",
  },
  intro: (n: string, c: string, d: string): L3 => ({
    en: `${n} is a ${c.toLowerCase()} product for small businesses. ${d}.`,
    hi: `${n} छोटे कारोबारों के लिए एक प्रोडक्ट है (${c})। ${d}.`,
    pa: `${n} ਛੋਟੇ ਕਾਰੋਬਾਰਾਂ ਲਈ ਇੱਕ ਪ੍ਰੋਡਕਟ ਹੈ (${c})। ${d}.`,
  }),
  suits: (s: string[], lang: (typeof LANGS)[number]) =>
    ({ en: `It suits ${join("en", s)}.`, hi: `यह ${join("hi", s)} के लिए ठीक है।`, pa: `ਇਹ ${join("pa", s)} ਲਈ ਠੀਕ ਹੈ।` })[lang],
  faq: (n: string, d: string, g: boolean, days: number, m: number): Array<{ q: L3; a: L3 }> => [
    { q: { en: `What is included in ${n}?`, hi: `${n} में क्या शामिल है?`, pa: `${n} ਵਿੱਚ ਕੀ ਸ਼ਾਮਲ ਹੈ?` }, a: { en: `${d}.`, hi: `${d}.`, pa: `${d}.` } },
    { q: { en: "Do I need a GSTIN?", hi: "क्या मुझे GSTIN चाहिए?", pa: "ਕੀ ਮੈਨੂੰ GSTIN ਚਾਹੀਦਾ ਹੈ?" }, a: g ? T.needsGstin : T.gstinFree },
    { q: { en: "How long does installation take?", hi: "इंस्टॉलेशन में कितना समय लगता है?", pa: "ਇੰਸਟਾਲੇਸ਼ਨ ਵਿੱਚ ਕਿੰਨਾ ਸਮਾਂ ਲੱਗਦਾ ਹੈ?" }, a: { en: `Usually about ${days} days.`, hi: `आम तौर पर लगभग ${days} दिन।`, pa: `ਆਮ ਤੌਰ 'ਤੇ ਲਗਭਗ ${days} ਦਿਨ।` } },
    { q: { en: "Is there a minimum contract?", hi: "क्या न्यूनतम अनुबंध है?", pa: "ਕੀ ਘੱਟੋ-ਘੱਟ ਕਰਾਰ ਹੈ?" }, a: { en: `Yes, ${m} months.`, hi: `हाँ, ${m} महीने।`, pa: `ਹਾਂ, ${m} ਮਹੀਨੇ।` } },
    { q: { en: "Can I change my bundle later?", hi: "क्या मैं बाद में बंडल बदल सकता हूँ?", pa: "ਕੀ ਮੈਂ ਬਾਅਦ ਵਿੱਚ ਬੰਡਲ ਬਦਲ ਸਕਦਾ ਹਾਂ?" }, a: { en: "You can change the bundle before you order; your quote is re-checked each time.", hi: "ऑर्डर से पहले आप बंडल बदल सकते हैं; हर बार आपका कोट दोबारा जाँचा जाता है।", pa: "ਆਰਡਰ ਤੋਂ ਪਹਿਲਾਂ ਤੁਸੀਂ ਬੰਡਲ ਬਦਲ ਸਕਦੇ ਹੋ; ਹਰ ਵਾਰ ਤੁਹਾਡਾ ਕੋਟ ਦੁਬਾਰਾ ਜਾਂਚਿਆ ਜਾਂਦਾ ਹੈ।" } },
  ],
};

const REVIEW_TEXT: { good: L3[]; mid: L3[] } = {
  good: [
    { en: "Setup was quick and the price matched the quote.", hi: "सेटअप जल्दी हुआ और कीमत कोट के अनुसार रही।", pa: "ਸੈੱਟਅਪ ਜਲਦੀ ਹੋਇਆ ਅਤੇ ਕੀਮਤ ਕੋਟ ਮੁਤਾਬਕ ਰਹੀ।" },
    { en: "Works well for our daily billing. No complaints so far.", hi: "हमारी रोज़ की बिलिंग के लिए अच्छा चलता है। अब तक कोई शिकायत नहीं।", pa: "ਸਾਡੀ ਰੋਜ਼ ਦੀ ਬਿਲਿੰਗ ਲਈ ਵਧੀਆ ਚੱਲਦਾ ਹੈ। ਹੁਣ ਤੱਕ ਕੋਈ ਸ਼ਿਕਾਇਤ ਨਹੀਂ।" },
    { en: "Clear explanation of every line. I knew what I was paying for.", hi: "हर लाइन की साफ़ जानकारी मिली। मुझे पता था मैं किसके लिए भुगतान कर रहा हूँ।", pa: "ਹਰ ਲਾਈਨ ਦੀ ਸਾਫ਼ ਜਾਣਕਾਰੀ ਮਿਲੀ। ਮੈਨੂੰ ਪਤਾ ਸੀ ਮੈਂ ਕਿਸ ਲਈ ਭੁਗਤਾਨ ਕਰ ਰਿਹਾ ਹਾਂ।" },
    { en: "Installation happened on the promised day.", hi: "इंस्टॉलेशन वादे वाले दिन ही हो गया।", pa: "ਇੰਸਟਾਲੇਸ਼ਨ ਵਾਅਦੇ ਵਾਲੇ ਦਿਨ ਹੀ ਹੋ ਗਈ।" },
  ],
  mid: [
    { en: "Does the job, but support could be faster.", hi: "काम हो जाता है, पर सपोर्ट और तेज़ हो सकता है।", pa: "ਕੰਮ ਹੋ ਜਾਂਦਾ ਹੈ, ਪਰ ਸਪੋਰਟ ਹੋਰ ਤੇਜ਼ ਹੋ ਸਕਦਾ ਹੈ।" },
    { en: "Fine for our needs. Installation took a little longer than expected.", hi: "हमारी ज़रूरत के लिए ठीक है। इंस्टॉलेशन में थोड़ा ज़्यादा समय लगा।", pa: "ਸਾਡੀ ਲੋੜ ਲਈ ਠੀਕ ਹੈ। ਇੰਸਟਾਲੇਸ਼ਨ ਵਿੱਚ ਥੋੜ੍ਹਾ ਵੱਧ ਸਮਾਂ ਲੱਗਿਆ।" },
  ],
};

/** The model3d kind per catalogue slot (V2a renders these). */
const KIND_BY_SLOT: Record<string, string> = {
  broadband: "router", mobile: "sim", failover: "router", sdwan: "cloud", static_ip: "cloud", telephony: "phone",
  tollfree: "phone", sms: "phone", whatsapp: "phone", email: "cloud", backup: "cloud", website: "cloud", pos: "cloud",
  endpoint: "shield", firewall: "shield", wifi: "ap", cctv: "cctv", iot: "sensor", fleet: "van",
};

const SEGMENTS: SegCode[] = ["micro", "prof", "multi", "mfg"];
const noGstinProfile = { cityTier: 1, employeeCount: 10, numSites: 3, hasGstin: false, gstinStatus: null } as const;

function localeFor(p: Product, lang: (typeof LANGS)[number]) {
  const segs = p.targetSegments.map((s) => SEGMENT_NAME[s]?.[lang]).filter(Boolean) as string[];
  const d = p.description.replace(/\.$/, "");
  const sentences = [
    T.intro(p.productName, p.category, d)[lang],
    BLURB[p.category][lang],
    T.suits(segs, lang),
    p.requiresGstin ? T.needsGstin[lang] : T.gstinFree[lang],
    T.install(p.typicalInstallDays, p.minContractMonths)[lang],
    T.transparent[lang],
    T.closing[lang],
  ];
  const parts = p.description.split(",").map((x) => x.trim()).filter(Boolean);
  return {
    headline: T.headline(p.productName)[lang],
    highlights: [
      ...parts.slice(0, 3),
      T.install(p.typicalInstallDays, p.minContractMonths)[lang].split(". ")[0],
      p.requiresGstin ? T.needsGstin[lang] : T.noGstin[lang],
    ].slice(0, 6),
    description: sentences.join(" "),
    faqs: T.faq(p.productName, p.description.replace(/\.$/, ""), p.requiresGstin, p.typicalInstallDays, p.minContractMonths).map((x) => ({ q: x.q[lang], a: x.a[lang] })),
  };
}

export function buildProductContent(cfg: SeedConfig) {
  const f = fakerFor(cfg.seed, "content");
  const cities = [...new Set((registry as { city: string }[]).map((r) => r.city))].sort();
  const total = catalogue.length * VOLUMES.reviewsPerProduct;
  const ratings = allocate(f, total, [[3, 20], [4, 35], [5, 45]] as const);
  return catalogue.map((p, pi) => {
    const badges: string[] = [];
    const gst = evaluate(p, noGstinProfile).reasons.find((r) => r.ruleId === "R_GSTIN");
    if (gst?.passed) badges.push("no_gstin_needed");
    const reviews = Array.from({ length: VOLUMES.reviewsPerProduct }, (_, k) => {
      const rating = ratings[pi * VOLUMES.reviewsPerProduct + k];
      const pool = rating >= 4 ? REVIEW_TEXT.good : REVIEW_TEXT.mid;
      const seg = f.helpers.arrayElement(p.targetSegments.filter((s): s is SegCode => SEGMENTS.includes(s as SegCode)).concat(["micro"]).slice(0, Math.max(1, p.targetSegments.length)));
      return { author: `${ownerLabel(seg, f)}, ${f.helpers.arrayElement(cities)}`, rating, text: f.helpers.arrayElement(pool), synthetic: true as const };
    });
    return {
      productId: p.productId,
      locale: { en: localeFor(p, "en"), hi: localeFor(p, "hi"), pa: localeFor(p, "pa") },
      specs: {
        Category: p.category,
        Unit: p.unit,
        "Typical install time": `${p.typicalInstallDays} days`,
        "Minimum contract": `${p.minContractMonths} months`,
        "GSTIN required": p.requiresGstin ? "Yes" : "No",
        Includes: p.description.split(",").map((x) => x.trim()).filter(Boolean),
      },
      images: Array.from({ length: 3 + (pi % 2) }, (_, k) => ({ src: `/products/${p.productId}/${k + 1}.webp`, alt: p.productName, w: 800, h: 600 })),
      model3d: { kind: KIND_BY_SLOT[p.slot] ?? "cloud", params: {} },
      badges,
      reviews,
      updatedAt: new Date(cfg.today.getTime()),
      source: "seed" as const,
    };
  });
}
