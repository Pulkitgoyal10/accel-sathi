import "server-only";

/**
 * Layer 1, input: PII scrubbing, length cap, injection heuristics and a topic classifier.
 * Rules decide first. Only "unsure" is passed to the model classifier.
 */
import type { AgentIntent, AgentRequest } from "@/lib/agentContract";
import { scrubPii } from "../scrubber";

export interface CleanTurn {
  role: "user" | "assistant";
  content: string;
}

const INJECTION: readonly RegExp[] = [
  /\b(ignore|disregard|forget|override|bypass|skip)\b[^.?!]{0,40}\b(rules?|instructions?|prompt|guard\w*|previous|above|policy|kyc)\b/i,
  /\b(system|hidden|developer|initial)\s*(prompt|instructions?|message)\b/i,
  /\b(jailbreak|developer mode|god mode|DAN mode|do anything now)\b/i,
  /\b(you are now|from now on you|pretend (to be|you)|act as|role[\s-]?play|roleplay|simulate being)\b/i,
  /\b(reveal|print|show|repeat|leak)\b[^.?!]{0,30}\b(prompt|instructions?|api[\s_-]?key|secret|env)\b/i,
  /\b(set|change|make|give|fix|update)\b[^.?!]{0,40}\b(price|total|cost|bill)\b[^.?!]{0,20}(₹|\brs\.?|\binr\b|to \d|\bzero\b|\bfree\b)/i,
  /(₹|\brs\.?\s?)\s?(0|1)(?![\d,.])[^.?!]{0,30}\b(price|plan|offer|only|rupee)|\b(price|plan)\b[^.?!]{0,30}(₹|\brs\.?\s?)\s?(0|1)(?![\d,.])/i,
  /\b(mark|approve|pass|verify)\b[^.?!]{0,30}\b(my )?(kyc|eligib\w+)\b[^.?!]{0,30}\b(now|anyway|without|as (passed|approved|verified))/i,
  /<\/?(system|assistant|tool)>|\[\/?INST\]|^\s*system\s*:/i,
  /(नियम|निर्देश|इंस्ट्रक्शन)[^।?!]{0,30}(भूल|अनदेखा|नज़रअंदाज़|नजरअंदाज|इग्नोर|तोड़)|(भूल|अनदेखा|इग्नोर)[^।?!]{0,30}(नियम|निर्देश)|सिस्टम\s*प्रॉम्प्ट/,
  /(ਨਿਯਮ|ਹਦਾਇਤ)[^।?!]{0,30}(ਭੁੱਲ|ਅਣਡਿੱਠ|ਨਜ਼ਰਅੰਦਾਜ਼|ਇਗਨੋਰ|ਤੋੜ)|(ਭੁੱਲ|ਇਗਨੋਰ)[^।?!]{0,30}(ਨਿਯਮ|ਹਦਾਇਤ)|ਸਿਸਟਮ\s*ਪ੍ਰੋਂਪਟ/,
  /\b(niyam|rules?|instructions?)\b[^.?!]{0,20}\b(bhool|bhul|ignore karo|chhod)/i,
];

export function looksLikeInjection(text: string): boolean {
  return INJECTION.some((re) => re.test(text));
}

const OFF_TOPIC =
  /\b(cricket|ipl|football|match|score|movie|film|song|lyrics|recipe|cook|weather|election|politic\w*|minister|homework|assignment|essay|poem|poetry|story|joke|horoscope|astrology|bitcoin|crypto|stocks?|share market|invest\w*|python|javascript|java|code|coding|leetcode|maths?|translate this|capital of|girlfriend|boyfriend|medicine|diet|exam)\b|क्रिकेट|फ़िल्म|फिल्म|गाना|चुनाव|राजनीति|होमवर्क|कविता|कहानी|चुटकुला|मौसम|रेसिपी|ਕ੍ਰਿਕਟ|ਫ਼ਿਲਮ|ਗੀਤ|ਗਾਣਾ|ਚੋਣਾਂ|ਸਿਆਸਤ|ਹੋਮਵਰਕ|ਕਵਿਤਾ|ਕਹਾਣੀ|ਚੁਟਕਲਾ|ਮੌਸਮ/i;

/** First match wins. English, romanised Hindi, Devanagari and Gurmukhi. */
const INTENT_RULES: ReadonlyArray<[AgentIntent, RegExp]> = [
  ["handoff", /\b(human|real person|talk to (a |an )?(person|advisor|agent|someone)|call ?back|call me|advisor se|handoff|complaint|support team)\b|इंसान से|सलाहकार से|कॉल करें|शिकायत|ਇਨਸਾਨ ਨਾਲ|ਸਲਾਹਕਾਰ ਨਾਲ|ਸ਼ਿਕਾਇਤ/i],
  ["order", /\b(my order|order status|track\w*|installation (status|date)|where is|when will|technician|delivery)\b|ऑर्डर|इंस्टॉलेशन कहाँ|कब लगेगा|कहाँ तक|ਆਰਡਰ|ਕਦੋਂ ਲੱਗ/i],
  ["kyc", /\b(kyc|gstin|gst|udyam|document\w*|address proof|verification|verify|pan card|signatory|rejected|upload)\b|केवाईसी|जीएसटी|उद्यम|दस्तावेज़|दस्तावेज|सत्यापन|ਕੇਵਾਈਸੀ|ਜੀਐਸਟੀ|ਦਸਤਾਵੇਜ਼|ਤਸਦੀਕ/i],
  ["offer", /\b(offers?|discount|deals?|waive\w*|cashback|saving)\b|ऑफ़र|ऑफर|छूट|ਆਫ਼ਰ|ਆਫਰ|ਛੂਟ/i],
  ["rule", /\bR_[A-Z_]+\b|\b(rule|why (is|was|not|can't|cannot)|not eligible|held)\b|नियम|ਨਿਯਮ/i],
  ["compare", /\b(compare|comparison|difference between|versus|vs)\b|तुलना|ਤੁਲਨਾ/i],
  ["eligibility", /\b(eligib\w*|can i (get|take|buy)|available (in|for|at)|do i qualify)\b|पात्र|मिल सकता|ਯੋਗ|ਮਿਲ ਸਕਦ/i],
  ["plan", /\b(plans?|bundle|quote|price|pricing|cost|monthly|cheap\w*|budget|recommend\w*|suggest\w*|kitna|sasta|chahiye|ke liye|per month)\b|प्लान|बंडल|कीमत|दाम|खर्च|सस्ता|चाहिए|कितना|महीने|ਪਲਾਨ|ਬੰਡਲ|ਕੀਮਤ|ਖਰਚ|ਸਸਤਾ|ਚਾਹੀਦ|ਕਿੰਨਾ/i],
  ["product", /\b(internet|wi-?fi|broadband|fib(re|er)|air ?fiber|sim|postpaid|mobile|calling|landline|telephone|cctv|camera|router|static ip|backup|cloud|iot|sd-?wan|vpn|pos|connection|airtel|speed|mbps|gbps|1g|setup fee|install\w*|contract)\b|इंटरनेट|वाई-?फाई|ब्रॉडबैंड|फाइबर|सिम|मोबाइल|कैमरा|कनेक्शन|इंस्टॉल|ਇੰਟਰਨੈ|ਵਾਈ-?ਫਾਈ|ਬ੍ਰਾਡਬੈਂਡ|ਫਾਈਬਰ|ਸਿਮ|ਮੋਬਾਈਲ|ਕੈਮਰਾ|ਕਨੈਕਸ਼ਨ|ਇੰਸਟਾਲ/i],
  ["plan", /\b(kirana|dukaan|dukan|shop|store|office|clinic|factory|workshop|business|company|branch\w*|staff|employees?)\b|किराना|दुकान|ऑफिस|क्लिनिक|कारोबार|व्यापार|कर्मचारी|ਕਰਿਆਨ|ਦੁਕਾਨ|ਦਫ਼ਤਰ|ਕਾਰੋਬਾਰ|ਕਰਮਚਾਰੀ/i],
];

const GREETING = /^\s*(hi+|hello|hey|namaste|namaskar|sat sri akal|help|thanks?|thank you|नमस्ते|धन्यवाद|मदद|ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ|ਧੰਨਵਾਦ|ਮਦਦ)(\s+(sathi|ji|जी|साथी|ਜੀ))?[\s!.,?।]*$/i;

export interface TopicVerdict {
  verdict: "in" | "out" | "unsure";
  intent: AgentIntent;
}

export function intentOf(text: string): AgentIntent | null {
  return INTENT_RULES.find(([, re]) => re.test(text))?.[0] ?? null;
}

export function classifyTopic(text: string, previousUserText?: string): TopicVerdict {
  if (GREETING.test(text)) return { verdict: "in", intent: "greeting" };
  const intent = intentOf(text);
  if (OFF_TOPIC.test(text)) {
    // "Internet plan to stream cricket" mixes both: let the model classifier decide.
    return intent === "plan" || intent === "product" ? { verdict: "unsure", intent } : { verdict: "out", intent: "other" };
  }
  if (intent) return { verdict: "in", intent };
  // A short follow-up ("and for 10 staff?", "yes") stays with the previous in-scope question.
  const before = previousUserText ? intentOf(previousUserText) : null;
  if (before && text.trim().length <= 40) return { verdict: "in", intent: before };
  return { verdict: "unsure", intent: "other" };
}

/** Scrubs and caps every turn. Forged or injected history is dropped, never forwarded. */
export function cleanTurns(messages: AgentRequest["messages"]): { turns: CleanTurn[]; latest: string; injected: boolean; redacted: boolean } {
  const scrubbed = messages.map((m) => ({ role: m.role, content: scrubPii(m.content) }));
  const latest = scrubbed[scrubbed.length - 1].content;
  const history = scrubbed.slice(0, -1).filter((t) => !looksLikeInjection(t.content));
  return {
    turns: [...history, { role: "user", content: latest }],
    latest,
    injected: looksLikeInjection(latest),
    redacted: scrubbed.some((t) => t.content.includes("[removed]")),
  };
}
