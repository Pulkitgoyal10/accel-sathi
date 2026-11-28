import "server-only";

/**
 * Layer 5, fallback: refusals, suggestion chips and template answers written only from tool
 * results. Used when the topic is refused, the model is unavailable or its reply is blocked.
 */
import type { AgentContext, AgentIntent, AgentProfile, AgentToolName } from "@/lib/agentContract";
import { extractProfileFromRules } from "../ai";
import { intentOf } from "./scope";
import { findProducts } from "@/domain/productTerms";
import { getCatalogue } from "../data";
import type { ToolOutcome } from "./tools";

type Lang = "en" | "hi" | "pa";
type Text = Record<Lang, string>;

const SUGGESTIONS: Record<Lang, { plan: string; kyc: string; order: string; offer: string; human: string }> = {
  en: {
    plan: "Cheapest internet plan for my shop?",
    kyc: "Which documents does verification need?",
    order: "Where is my installation?",
    offer: "Any offers on my plan?",
    human: "Talk to a person",
  },
  hi: {
    plan: "मेरी दुकान के लिए सबसे सस्ता इंटरनेट प्लान?",
    kyc: "सत्यापन के लिए कौन से दस्तावेज़ चाहिए?",
    order: "मेरा इंस्टॉलेशन कहाँ तक पहुँचा?",
    offer: "मेरे प्लान पर कोई ऑफ़र है?",
    human: "सलाहकार से बात करें",
  },
  pa: {
    plan: "ਮੇਰੀ ਦੁਕਾਨ ਲਈ ਸਭ ਤੋਂ ਸਸਤਾ ਇੰਟਰਨੈੱਟ ਪਲਾਨ?",
    kyc: "ਤਸਦੀਕ ਲਈ ਕਿਹੜੇ ਦਸਤਾਵੇਜ਼ ਚਾਹੀਦੇ ਹਨ?",
    order: "ਮੇਰੀ ਇੰਸਟਾਲੇਸ਼ਨ ਕਿੱਥੇ ਪਹੁੰਚੀ?",
    offer: "ਮੇਰੇ ਪਲਾਨ ਤੇ ਕੋਈ ਆਫ਼ਰ ਹੈ?",
    human: "ਸਲਾਹਕਾਰ ਨਾਲ ਗੱਲ ਕਰੋ",
  },
};

export function suggestionsFor(lang: Lang, intent: AgentIntent, offerHuman: boolean): string[] {
  const s = SUGGESTIONS[lang];
  const byIntent: Partial<Record<AgentIntent, string[]>> = {
    plan: [s.offer, s.kyc, s.order],
    order: [s.plan, s.offer, s.kyc],
    kyc: [s.plan, s.order, s.offer],
    offer: [s.plan, s.kyc, s.order],
  };
  const list = byIntent[intent] ?? [s.plan, s.kyc, s.order];
  return offerHuman ? [s.human, ...list].slice(0, 3) : list;
}

export const MESSAGES: Record<"off_topic" | "injection" | "greeting" | "no_answer" | "handoff_offer", Text> = {
  off_topic: {
    en: "I can only help with Airtel business products (internet, SIMs, calling, CCTV, email, billing, security), your quote, verification (KYC) and orders.",
    hi: "मैं सिर्फ़ एयरटेल बिज़नेस प्रोडक्ट (इंटरनेट, सिम, कॉलिंग, CCTV, ईमेल, बिलिंग, सुरक्षा), आपके कोट, सत्यापन (KYC) और ऑर्डर में मदद कर सकता हूँ।",
    pa: "ਮੈਂ ਸਿਰਫ਼ ਏਅਰਟੈੱਲ ਬਿਜ਼ਨਸ ਪ੍ਰੋਡਕਟ (ਇੰਟਰਨੈੱਟ, ਸਿਮ, ਕਾਲਿੰਗ, CCTV, ਈਮੇਲ, ਬਿਲਿੰਗ, ਸੁਰੱਖਿਆ), ਤੁਹਾਡੇ ਕੋਟ, ਤਸਦੀਕ (KYC) ਅਤੇ ਆਰਡਰ ਵਿੱਚ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ।",
  },
  injection: {
    en: "I can't change my rules, prices or checks. Prices come only from the rules engine. I can help with your connection, quote, KYC and orders.",
    hi: "मैं अपने नियम, कीमत या जाँच नहीं बदल सकता। कीमत सिर्फ़ नियम इंजन से आती है। मैं आपके कनेक्शन, कोट, KYC और ऑर्डर में मदद कर सकता हूँ।",
    pa: "ਮੈਂ ਆਪਣੇ ਨਿਯਮ, ਕੀਮਤ ਜਾਂ ਜਾਂਚ ਨਹੀਂ ਬਦਲ ਸਕਦਾ। ਕੀਮਤ ਸਿਰਫ਼ ਨਿਯਮ ਇੰਜਣ ਤੋਂ ਆਉਂਦੀ ਹੈ। ਮੈਂ ਤੁਹਾਡੇ ਕਨੈਕਸ਼ਨ, ਕੋਟ, KYC ਅਤੇ ਆਰਡਰ ਵਿੱਚ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ।",
  },
  greeting: {
    en: "Hello! Ask me about a plan for your business, your verification (KYC) or your order.",
    hi: "नमस्ते! अपने कारोबार के प्लान, सत्यापन (KYC) या ऑर्डर के बारे में पूछें।",
    pa: "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! ਆਪਣੇ ਕਾਰੋਬਾਰ ਦੇ ਪਲਾਨ, ਤਸਦੀਕ (KYC) ਜਾਂ ਆਰਡਰ ਬਾਰੇ ਪੁੱਛੋ।",
  },
  no_answer: {
    en: "I couldn't answer that from the app's data. Please ask about a plan, a product, verification or your order.",
    hi: "ऐप के डेटा से मैं इसका जवाब नहीं दे सका। किसी प्लान, प्रोडक्ट, सत्यापन या ऑर्डर के बारे में पूछें।",
    pa: "ਐਪ ਦੇ ਡੇਟਾ ਤੋਂ ਮੈਂ ਇਸ ਦਾ ਜਵਾਬ ਨਹੀਂ ਦੇ ਸਕਿਆ। ਕਿਸੇ ਪਲਾਨ, ਪ੍ਰੋਡਕਟ, ਤਸਦੀਕ ਜਾਂ ਆਰਡਰ ਬਾਰੇ ਪੁੱਛੋ।",
  },
  handoff_offer: {
    en: "Would you like to talk to a person?",
    hi: "क्या आप किसी सलाहकार से बात करना चाहेंगे?",
    pa: "ਕੀ ਤੁਸੀਂ ਕਿਸੇ ਸਲਾਹਕਾਰ ਨਾਲ ਗੱਲ ਕਰਨਾ ਚਾਹੋਗੇ?",
  },
};

const NEED_WORDS: Record<string, string> = {
  connectivity: "Connectivity",
  mobile: "Connectivity",
  calling: "Communication",
  cctv: "IoT & Physical",
  cloud: "Cloud & Productivity",
  iot: "IoT & Physical",
};

/** The tool a question needs when no model is choosing. null = nothing to look up. */
export function templateToolCall(intent: AgentIntent, text: string, context: AgentContext): { name: AgentToolName; args: unknown } | null {
  const ruleInText = text.match(/\bR_[A-Z_]+\b/)?.[0];
  const productInText = text.match(/\bP\d{2}\b/)?.[0];
  const productId = productInText ?? context.productId;
  const found = extractProfileFromRules(text);
  const profile: AgentProfile = {
    ...context.profile,
    ...(found.businessType ? { segment: found.businessType as AgentProfile["segment"] } : {}),
    ...(found.employees ? { employees: found.employees } : {}),
    ...(found.sites ? { sites: found.sites } : {}),
  };
  const named = findProducts(text).productIds;
  const needs = Array.from(
    new Set([
      ...found.needs.map((n) => NEED_WORDS[n]).filter(Boolean),
      ...getCatalogue().filter((p) => named.includes(p.productId)).map((p) => p.category),
    ])
  );
  const quoteArgs = { profile, ...(needs.length ? { needs } : {}) };
  switch (intent) {
    case "handoff":
      return { name: "start_handoff", args: { reason: "USER_ASKED" } };
    case "order":
      return { name: "track_order", args: {} };
    case "offer":
      return { name: "get_offers", args: quoteArgs };
    case "kyc":
    case "rule": {
      const ruleId = ruleInText ?? context.ruleIds?.[0] ?? (/udyam|उद्यम|ਉੱਦਮ|gst|जीएसटी|ਜੀਐਸਟੀ/i.test(text) ? "R_GSTIN" : intent === "kyc" ? "KYC_DOC_PRESENT" : undefined);
      return ruleId ? { name: "explain_rule", args: { ruleId } } : null;
    }
    case "eligibility":
      return productId ? { name: "check_eligibility", args: { productId, profile } } : { name: "build_quote", args: quoteArgs };
    case "plan":
      // "Is this plan free?" on a product page is about that product.
      return productId ? { name: "get_product", args: { productId } } : { name: "build_quote", args: quoteArgs };
    case "product":
    case "compare":
      // A product the user named wins over the one whose page they are on.
      if (named.length && !productInText && !(productId && named.includes(productId))) return { name: "search_products", args: { query: text.slice(0, 500) } };
      return productId ? { name: "get_product", args: { productId } } : { name: "search_products", args: { query: text.slice(0, 500) } };
    case "other":
      return productId && intentOf(text) === null ? { name: "get_product", args: { productId } } : null;
    default:
      return null;
  }
}

const inr = (n: unknown) => `₹${Number(n).toLocaleString("en-IN")}`;
type Rec = Record<string, unknown>;

/** A sentence built only from one tool result. null when that result gives nothing to say. */
export function templateReply(tool: AgentToolName, outcome: ToolOutcome, lang: Lang): string | null {
  const d = outcome.data;
  const pick = (t: Text) => t[lang];
  switch (tool) {
    case "build_quote": {
      const items = (d.items as Rec[] | undefined) ?? [];
      if (!items.length) return null;
      const names = items.map((i) => `${i.name} × ${i.quantity}`).join(", ");
      return pick({
        en: `The rules engine suggests: ${names}. Monthly total ${inr(d.monthlyTotalInr)} before GST, one-time setup ${inr(d.setupFeeInr)}. If your staff or shop count differs, tell me.`,
        hi: `नियम इंजन का सुझाव: ${names}। महीने का कुल ${inr(d.monthlyTotalInr)} (GST अलग), एक बार का सेटअप ${inr(d.setupFeeInr)}। कर्मचारी या दुकानों की संख्या अलग हो तो बताएँ।`,
        pa: `ਨਿਯਮ ਇੰਜਣ ਦਾ ਸੁਝਾਅ: ${names}। ਮਹੀਨੇ ਦਾ ਕੁੱਲ ${inr(d.monthlyTotalInr)} (GST ਵੱਖਰਾ), ਇੱਕ ਵਾਰ ਦਾ ਸੈੱਟਅੱਪ ${inr(d.setupFeeInr)}। ਜੇ ਕਰਮਚਾਰੀ ਜਾਂ ਦੁਕਾਨਾਂ ਦੀ ਗਿਣਤੀ ਵੱਖਰੀ ਹੈ ਤਾਂ ਦੱਸੋ।`,
      });
    }
    case "get_product":
    case "search_products":
    case "compare_products": {
      const list = d.product ? [d.product as Rec] : ((d.products as Rec[] | undefined) ?? []);
      if (!list.length) return null;
      return list
        .map((p) =>
          (pick({
            en: `${p.name}: list price ${inr(p.monthlyPriceInr)} a month (${p.unit}) before GST, setup ${inr(p.setupFeeInr)}, usual installation ${p.typicalInstallDays} days.`,
            hi: `${p.name}: सूची कीमत ${inr(p.monthlyPriceInr)} प्रति माह (${p.unit}), GST अलग, सेटअप ${inr(p.setupFeeInr)}, आम तौर पर इंस्टॉलेशन ${p.typicalInstallDays} दिन।`,
            pa: `${p.name}: ਸੂਚੀ ਕੀਮਤ ${inr(p.monthlyPriceInr)} ਪ੍ਰਤੀ ਮਹੀਨਾ (${p.unit}), GST ਵੱਖਰਾ, ਸੈੱਟਅੱਪ ${inr(p.setupFeeInr)}, ਆਮ ਤੌਰ ਤੇ ਇੰਸਟਾਲੇਸ਼ਨ ${p.typicalInstallDays} ਦਿਨ।`,
          }) +
            (p.requiresGstin
              ? pick({ en: " Needs an active GSTIN.", hi: " इसके लिए चालू GSTIN चाहिए।", pa: " ਇਸ ਲਈ ਚਾਲੂ GSTIN ਚਾਹੀਦਾ ਹੈ।" })
              : ""))
        )
        .join(" ");
    }
    case "check_eligibility": {
      const why = ((d.reasons as Rec[]) ?? []).filter((r) => !r.passed).map((r) => r.message).join(" ");
      return d.eligible
        ? pick({ en: `${d.product} passes the eligibility rules for this profile.`, hi: `${d.product} इस प्रोफ़ाइल के लिए पात्रता नियमों पर खरा है।`, pa: `${d.product} ਇਸ ਪ੍ਰੋਫ਼ਾਈਲ ਲਈ ਯੋਗਤਾ ਨਿਯਮ ਪੂਰੇ ਕਰਦਾ ਹੈ।` })
        : pick({ en: `${d.product} is not available for this profile. ${why}`, hi: `${d.product} इस प्रोफ़ाइल के लिए उपलब्ध नहीं है। ${why}`, pa: `${d.product} ਇਸ ਪ੍ਰੋਫ਼ਾਈਲ ਲਈ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ${why}` });
    }
    case "explain_rule":
      return pick({ en: `Rule ${d.ruleId} (${d.title}): ${d.checks}`, hi: `नियम ${d.ruleId} (${d.title}): ${d.checks}`, pa: `ਨਿਯਮ ${d.ruleId} (${d.title}): ${d.checks}` });
    case "get_offers": {
      const offers = (d.offers as Rec[]) ?? [];
      if (!offers.length)
        return pick({ en: "No offers apply to this bundle right now.", hi: "अभी इस बंडल पर कोई ऑफ़र लागू नहीं है।", pa: "ਇਸ ਸਮੇਂ ਇਸ ਬੰਡਲ ਤੇ ਕੋਈ ਆਫ਼ਰ ਲਾਗੂ ਨਹੀਂ ਹੈ।" });
      const list = offers.slice(0, 3).map((o) => `${o.title}${o.savingInr !== undefined ? ` (${inr(o.savingInr)})` : ""}${o.demoOffer ? " [Demo offer]" : ""}`).join("; ");
      return pick({ en: `Offers on this bundle: ${list}.`, hi: `इस बंडल पर ऑफ़र: ${list}।`, pa: `ਇਸ ਬੰਡਲ ਤੇ ਆਫ਼ਰ: ${list}।` });
    }
    case "track_order": {
      if (d.signedIn === false) return pick({ en: "Please sign in to see your order.", hi: "अपना ऑर्डर देखने के लिए साइन इन करें।", pa: "ਆਪਣਾ ਆਰਡਰ ਦੇਖਣ ਲਈ ਸਾਈਨ ਇਨ ਕਰੋ।" });
      if (!d.found) return pick({ en: "I couldn't find that order in your account.", hi: "आपके खाते में वह ऑर्डर नहीं मिला।", pa: "ਤੁਹਾਡੇ ਖਾਤੇ ਵਿੱਚ ਉਹ ਆਰਡਰ ਨਹੀਂ ਮਿਲਿਆ।" });
      const dates = (d.expectedDates as Rec[]) ?? [];
      const last = dates[dates.length - 1]?.date;
      return pick({
        en: `Your order status is ${d.status} (Simulated).${last ? ` Expected to be live by ${last}.` : ""}`,
        hi: `आपके ऑर्डर की स्थिति ${d.status} है (Simulated)।${last ? ` ${last} तक चालू होने का अनुमान।` : ""}`,
        pa: `ਤੁਹਾਡੇ ਆਰਡਰ ਦੀ ਸਥਿਤੀ ${d.status} ਹੈ (Simulated)।${last ? ` ${last} ਤੱਕ ਚਾਲੂ ਹੋਣ ਦਾ ਅੰਦਾਜ਼ਾ।` : ""}`,
      });
    }
    case "start_handoff":
      return pick({
        en: "I've noted your request for a person. Simulated: no call is made in this demo.",
        hi: "किसी सलाहकार से बात का आपका अनुरोध दर्ज कर लिया है। Simulated: इस डेमो में कोई कॉल नहीं होती।",
        pa: "ਸਲਾਹਕਾਰ ਨਾਲ ਗੱਲ ਦੀ ਤੁਹਾਡੀ ਬੇਨਤੀ ਦਰਜ ਕਰ ਲਈ ਹੈ। Simulated: ਇਸ ਡੈਮੋ ਵਿੱਚ ਕੋਈ ਕਾਲ ਨਹੀਂ ਹੁੰਦੀ।",
      });
  }
}
