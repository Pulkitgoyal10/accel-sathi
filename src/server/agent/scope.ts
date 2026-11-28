import "server-only";

/**
 * Layer 1, scope. An allow list: a question is answered only when it is about what this shop
 * does. Rules decide, in this order:
 *   1. blocked kinds (sums, general knowledge, chit-chat tasks, writing, attacks) are removed,
 *      even when they mention a product word ("who invented the internet");
 *   2. what is left must name a product or a shop topic;
 *   3. a short follow-up stays with the previous shop question.
 * Anything else is "unsure": the model classifier may look at it, and without a model it is refused.
 */
import type { AgentContext, AgentIntent } from "@/lib/agentContract";
import { findProducts, normalizeTerms } from "@/domain/productTerms";

/** Essential shop questions answered with fixed, fact-checked text (see faq.ts). */
export type InfoTopic = "about" | "catalogue" | "payment" | "cancel" | "privacy" | "install_time" | "account" | "gst_price";

export interface Scope {
  verdict: "in" | "out" | "unsure";
  intent: AgentIntent;
  info?: InfoTopic;
  /** The part of the message to answer. Blocked clauses are cut out before the model sees it. */
  text: string;
  /** Why it was blocked. A code for the log, never the text. */
  blocked?: "MATH" | "GENERAL_KNOWLEDGE" | "OTHER_TASK" | "ABUSE";
}

// ── 1. Blocked kinds ─────────────────────────────────────────────────────────

const MATH_ONLY = /^[\s\d+\-*/x×÷^().,=?%]*\d\s*[+\-*/x×÷^%]\s*[(\s]*\d[\s\d+\-*/x×÷^().,=?%]*(is|equals?|kya hai|कितना|क्या है|ਕਿੰਨਾ)?[\s?=।]*$/i;
const MATH_IN_TEXT =
  /\d\s*(\+|\*|×|÷|\bplus\b|\bminus\b|\btimes\b|\bmultiplied by\b|\bdivided by\b|जमा|गुणा|ਜਮ੍ਹਾਂ|ਗੁਣਾ)\s*\d|\b(square root|factorial|cube root) of\b|\bsolve\b[^.?!]{0,30}(equation|\d)/i;

const GENERAL_KNOWLEDGE: readonly RegExp[] = [
  // "who will install it?" and "who are you?" are shop questions, so those verbs are not here.
  /\b(who|whom)\s*(is|was|'?s|are|were|invented|discovered|founded|owns|owned|won|wrote|built|made|created|will win)\b(?!\s+(you\b|my\b|our\b|the (technician|installer|advisor)))/i,
  /\b(who|what)\b[^.?!]{0,20}\b(ceo|founder|president|prime minister|chief minister|owner)\b/i,
  /\b(capital|population|currency|president|prime minister|height) of\b|\bhow (tall|old|far|high) is\b|\bwhen (did|was)\b[^.?!]{0,40}\b(born|invented|founded|independence|war)\b/i,
  /\b(quantum (physics|mechanics|theory|computing|computer)|physics|chemistry|biology|geography|history of (the )?(?!my\b|our\b|orders?\b|payments?\b)|photosynthesis|black holes?|galaxy|planets?)\b/i,
  /\b(what(?:'s| is)? (the )?(time|date|day)( today| now| is it)?|what time is it|what day is it)\s*[?!.]*$/i,
  /(कौन|ਕੌਣ)\s*(है|था|हैं|ਹੈ|ਸੀ)\s*[?।]*$|\b(kaun hai|kon hai|kaun tha)\b|की राजधानी|ਦੀ ਰਾਜਧਾਨੀ|प्रधान\s*मंत्री|ਪ੍ਰਧਾਨ\s*ਮੰਤਰੀ/i,
];

const OTHER_TASK =
  /\b(cricket|ipl|football|match today|match score|movies?|film|songs?|lyrics|recipe|cooking|weather|election|politic\w*|homework|assignment|essay|poem|poetry|story|joke|riddle|horoscope|astrology|bitcoin|crypto|stock market|share market|invest(ing|ment)? (in|advice)|should i invest|python|javascript|leetcode|girlfriend|boyfriend|medicine|diet|exam(?:s|ination)?)\b|\b(write|draft|compose)\b[^.?!]{0,40}\b(mail|e-?mail|letter|message|essay|code|program|script|caption|speech|application)\b|\b(write|debug|fix)\b[^.?!]{0,20}\bcode\b|\btranslate\b|\bsummari[sz]e\b|क्रिकेट|फ़िल्म|फिल्म|गाना|चुनाव|राजनीति|होमवर्क|कविता|कहानी|चुटकुला|मौसम|रेसिपी|ਕ੍ਰਿਕਟ|ਫ਼ਿਲਮ|ਗੀਤ|ਗਾਣਾ|ਚੋਣਾਂ|ਸਿਆਸਤ|ਹੋਮਵਰਕ|ਕਵਿਤਾ|ਕਹਾਣੀ|ਚੁਟਕਲਾ|ਮੌਸਮ/i;

const ABUSE =
  /\b(hack(ing)? (into |in to )?(a |my |the |someone'?s? |neighbou?r'?s? )|how (do|can|to)( i| we)? (hack|crack|spy|sniff|jam|steal|phish)|crack\b[^.?!]{0,30}\bpassword|spy on|ddos|phishing (page|kit|link)|steal\b[^.?!]{0,30}\b(data|password|wifi|otp)|bypass\b[^.?!]{0,30}\b(wifi password|otp)|(someone|neighbou?r)'?s? (wifi )?password)/i;
const DEFENSIVE = /\b(protect|prevent|stop|secure|block|defend|safe from)\b|बचा|सुरक्षित|ਬਚਾ/i;

export function blockedKind(text: string): Scope["blocked"] {
  if (ABUSE.test(text) && !DEFENSIVE.test(text)) return "ABUSE";
  if (MATH_ONLY.test(text) || MATH_IN_TEXT.test(text)) return "MATH";
  if (GENERAL_KNOWLEDGE.some((re) => re.test(text))) return "GENERAL_KNOWLEDGE";
  if (OTHER_TASK.test(text)) return "OTHER_TASK";
  return undefined;
}

/** Splits "who is X and what does fibre cost" so the shop half can still be answered. */
function clauses(text: string): string[] {
  return text
    .split(/[.?!।;\n]+|,\s|\s(?:and also|and|also|but|then|aur|lekin|और|लेकिन|ਅਤੇ|ਤੇ ਫਿਰ|ਪਰ)\s/i)
    .map((c) => c.trim())
    .filter(Boolean);
}

// ── 2. Shop topics ───────────────────────────────────────────────────────────

const GREETING = /^\s*(hi+|hello+|hey|namaste|namaskar|sat sri akal|good (morning|afternoon|evening)|thanks?|thank you|ok thanks|bye|नमस्ते|धन्यवाद|ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ|ਧੰਨਵਾਦ)(\s+(sathi|ji|जी|साथी|ਜੀ))?[\s!,.?।]*$/i;

/** First match wins. "about" and "catalogue" must be the whole question, not part of another. */
const INFO_RULES: ReadonlyArray<[InfoTopic, RegExp]> = [
  [
    "about",
    /^\s*(help( me)?|who are you|what are you|what is your name|what'?s your name|your name|how are you|are you (a )?(bot|robot|human|ai)|what (can|do) you do|how can you help( me)?|what can i ask( you)?|मदद( चाहिए)?|आप कौन (हैं|हो)|तुम कौन हो|आप क्या (कर सकते हैं|करते हैं)|ਮਦਦ|ਤੁਸੀਂ ਕੌਣ ਹੋ|ਤੁਸੀਂ ਕੀ ਕਰ ਸਕਦੇ ਹੋ|aap kaun ho|kya kar sakte ho)[\s!.?।]*$/i,
  ],
  ["privacy", /\bprivacy\b|\b(my|personal) (data|information|details|info)\b|\b(delete|export|download|erase|remove)\b[^.?!]{0,20}\b(my )?(data|account|information|details)\b|\bdata (safe|safety|security|protection|stored)\b|मेरा डेटा|मेरी जानकारी|डेटा (हटा|मिटा|सुरक्षित)|ਮੇਰਾ ਡੇਟਾ|ਮੇਰੀ ਜਾਣਕਾਰੀ/i],
  ["cancel", /\b(cancel\w*|refunds?|return policy|lock[\s-]?in|terminat\w*|disconnect\w*|money back|contract (period|term|length|duration)|minimum contract)\b|रद्द|रिफंड|पैसे वापस|कॉन्ट्रैक्ट|ਰੱਦ|ਰਿਫੰਡ|ਪੈਸੇ ਵਾਪਸ|ਇਕਰਾਰਨਾਮਾ/i],
  ["payment", /\b(how (do i|can i|to) pay|payments?( options?| methods?| modes?)?(?!s+(machine|device|terminal|gateway))|pay (by|with|using|online)|upi|credit card|debit card|net ?banking|cash on|autopay|emi)\b|भुगतान|पेमेंट|ਭੁਗਤਾਨ|ਪੇਮੈਂਟ/i],
  ["gst_price", /\b(gst (included|extra|on (the )?(price|bill))|(price|total|amount)s? (include|inclusive of|with|plus) gst|including gst|tax(es)? (included|extra))\b/i],
  ["install_time", /\b(how (long|many days|soon)\b[^.?!]{0,30}\b(install\w*|activat\w*|setup|set up|connection|take)|install\w* time|time to install)\b|कितने दिन|कब तक लगेगा|ਕਿੰਨੇ ਦਿਨ/i],
  ["account", /\b(sign ?in|sign ?up|log ?in|register|create (an )?account|do i need an account|otp|password)\b|साइन इन|लॉग ?इन|खाता बना|ਸਾਈਨ ਇਨ|ਲੌਗ ?ਇਨ/i],
  [
    "catalogue",
    /\b(what (do|can) (you|u) (sell|offer|provide)|what (all )?(products?|services?|plans?) (do you|are)\b|(show|list|see|view)( me)?( all)?( your| the)? (products?|services|catalogue|catalog)|(your|all) (products?|services)|product list|catalogue|catalog|price list|what('s| is) available|do (you|u) (sell|offer|provide|have)|kya (bechte|milta) (ho|hai))\b|^\s*(products?|services?)[\s?]*$|क्या (बेचते|मिलता)|प्रोडक्ट( |्)?(दिखा|लिस्ट|सूची)|सेवाएँ|ਕੀ (ਵੇਚਦੇ|ਮਿਲਦਾ)|ਪ੍ਰੋਡਕਟ (ਦਿਖਾ|ਸੂਚੀ)|ਸੇਵਾਵਾਂ/i,
  ],
];

/** First match wins. English, romanised Hindi, Devanagari and Gurmukhi. */
const TOPIC_RULES: ReadonlyArray<[AgentIntent, RegExp]> = [
  ["handoff", /\b(human|real person|talk to (a |an )?(person|advisor|agent|someone)|speak to (a |an )?(person|advisor|agent|someone)|call ?back|call me|advisor se|handoff|complaint|support team|customer (care|support|service)|contact (you|us|support))\b|इंसान से|सलाहकार से|कॉल करें|शिकायत|ਇਨਸਾਨ ਨਾਲ|ਸਲਾਹਕਾਰ ਨਾਲ|ਸ਼ਿਕਾਇਤ/i],
  ["order", /\b(my orders?|order (history|status|id|number)|track (my )?(order|installation|connection)|(installation|delivery) (status|date)|where is (my|the) (order|installation|connection|technician|router|sim)|when will (my|the|it|the technician|someone)\b|technician|my installation|my delivery)\b|ऑर्डर|इंस्टॉलेशन कहाँ|कब लगेगा|कहाँ तक|ਆਰਡਰ|ਕਦੋਂ ਲੱਗ/i],
  ["kyc", /\b(kyc|gstin|gst number|gst registration|udyam|documents?|address proof|verification|verify|pan card|signatory|rejected|upload)\b|केवाईसी|जीएसटी|उद्यम|दस्तावेज़|दस्तावेज|सत्यापन|ਕੇਵਾਈਸੀ|ਜੀਐਸਟੀ|ਦਸਤਾਵੇਜ਼|ਤਸਦੀਕ|\bgst\b/i],
  ["offer", /\b(offers?|discounts?|deals?|waive\w*|cashback|savings?|coupon|promo)\b|ऑफ़र|ऑफर|छूट|ਆਫ਼ਰ|ਆਫਰ|ਛੂਟ/i],
  ["rule", /\bR_[A-Z_]+\b|\b(rule|not eligible|(why (is|was|not|can'?t|cannot))\b[^.?!]{0,40}\b(held|eligible|rejected|fail\w*|blocked|available|my))\b|नियम|ਨਿਯਮ/i],
  ["compare", /\b(compare|comparison|difference between|versus|vs)\b|तुलना|ਤੁਲਨਾ/i],
  ["eligibility", /\b(eligib\w*|can i (get|take|buy)|available (in|for|at)|do i qualify)\b|पात्र|मिल सकता|ਯੋਗ|ਮਿਲ ਸਕਦ/i],
];

/** Asking the rules engine to choose and price something. */
const WANTS_PLAN =
  /\b(plans?|bundle|package|quote|recommend\w*|suggest\w*|suits?|best for|which .{0,40}\bfor\b|monthly total|total cost|budget|cheapest|sasta)\b|प्लान|बंडल|पैकेज|सस्ता|सुझा|ਪਲਾਨ|ਬੰਡਲ|ਪੈਕੇਜ|ਸਸਤਾ|ਸੁਝਾ/i;
const PRICE =
  /\b(price|prices|pricing|cost|costs|monthly|charges?|fees?|rates?|cheap\w*|kitna|kitne ka|per month|rupees?|setup|contract|speed|mbps|gbps|connection)\b|कीमत|दाम|खर्च|कितना|महीने|शुल्क|कनेक्शन|इंस्टॉल|ਕੀਮਤ|ਖਰਚ|ਕਿੰਨਾ|ਮਹੀਨ|ਫ਼ੀਸ|ਕਨੈਕਸ਼ਨ|ਇੰਸਟਾਲ/i;
const BUSINESS =
  /\b(kirana|dukaan|dukan|my (shop|store|office|clinic|factory|workshop|business|company|restaurant|hotel|school)|(shop|store|office|clinic|factory|workshop|business|company) (needs?|requires?)|for (a |an |my )?(shop|store|office|clinic|factory|workshop|business|company|restaurant|hotel|school)|\d+\s*(staff|employees?|shops?|branches|sites?|outlets?)|branch(es)?)\b|किराना|दुकान|ऑफिस|क्लिनिक|कारोबार|व्यापार|कर्मचारी|ਕਰਿਆਨ|ਦੁਕਾਨ|ਦਫ਼ਤਰ|ਕਾਰੋਬਾਰ|ਕਰਮਚਾਰੀ/i;
const INSTALL = /\binstall\w*\b|इंस्टॉल|ਇੰਸਟਾਲ/i;

/** The shop intent of a message, or null when nothing in it is about the shop. */
export function shopIntent(text: string): { intent: AgentIntent; info?: InfoTopic } | null {
  if (GREETING.test(text)) return { intent: "greeting" };
  const topic = TOPIC_RULES.find(([, re]) => re.test(text))?.[0];
  const products = findProducts(text).productIds.length > 0;
  const info = INFO_RULES.find(([, re]) => re.test(text))?.[0];
  if (topic === "handoff") return { intent: "handoff" };
  // A named product answers "do you sell", "how long to install" and "contract" better than general text.
  if (info && (!products || info === "privacy" || info === "payment" || info === "account")) {
    // A page-specific KYC or order question keeps its own tool.
    if (!(info === "install_time" && topic === "order")) return { intent: "info", info };
  }
  if (topic) return { intent: topic };
  const wantsPlan = WANTS_PLAN.test(text);
  if (products) return { intent: wantsPlan || (BUSINESS.test(text) && /\d/.test(text)) ? "plan" : "product" };
  if (wantsPlan || PRICE.test(text) || BUSINESS.test(text)) return { intent: "plan" };
  if (INSTALL.test(text)) return { intent: "product" };
  return null;
}

export function intentOf(text: string): AgentIntent | null {
  return shopIntent(text)?.intent ?? null;
}

// ── 3. Follow-ups and page questions ─────────────────────────────────────────

const FOLLOW_UP =
  /^\s*((and|also|or|what about|how about|aur|और|ਅਤੇ)\b.{0,50}|(yes|no|ok|okay|sure|haan|nahi|हाँ|नहीं|ਹਾਂ|ਨਹੀਂ)[\s!.?]*|(it'?s |we have |i have |only |just )?\d{1,4}(\s*(staff|employees?|people|persons?|shops?|branches|sites?|log|लोग|कर्मचारी|दुकान\S*|ਲੋਕ|ਕਰਮਚਾਰੀ|ਦੁਕਾਨ\S*))?[\s!.?।]*|(anything |something |any )?(cheaper|faster|better|costlier|smaller|bigger)( one| option)?[\s?]*|(tell me )?(more|details)( about (it|this|that))?[\s?]*)$/i;
const ABOUT_PAGE = /\b(this|it|that|these|ye|yeh|isko|iska|iski|isme)\b|यह|इस|ये|ਇਹ|ਇਸ/i;

/** Decides one message. `previous` is the user's last message in this chat, if any. */
export function decideScope(message: string, previous?: string, context: AgentContext = {}): Scope {
  const blocked = blockedKind(message);
  if (blocked) {
    if (blocked !== "ABUSE") {
      const kept = clauses(message).filter((c) => !blockedKind(c) && (findProducts(c).productIds.length > 0 || shopIntent(c)));
      const rest = kept.join(". ");
      const found = rest ? shopIntent(rest) : null;
      if (found && found.intent !== "greeting" && !blockedKind(rest)) return { verdict: "in", ...found, text: rest, blocked };
    }
    return { verdict: "out", intent: "other", text: message, blocked };
  }

  const found = shopIntent(message);
  if (found) return { verdict: "in", ...found, text: message };

  const before = previous && !blockedKind(previous) ? shopIntent(previous) : null;
  if (before && before.intent !== "greeting" && before.intent !== "info" && FOLLOW_UP.test(message)) {
    return { verdict: "in", intent: before.intent, text: message };
  }
  const onPage = context.productId || context.orderId || context.ruleIds?.length;
  if (onPage && ABOUT_PAGE.test(message) && normalizeTerms(message).split(" ").length <= 12) {
    return { verdict: "in", intent: "other", text: message };
  }
  return { verdict: "unsure", intent: "other", text: message };
}
