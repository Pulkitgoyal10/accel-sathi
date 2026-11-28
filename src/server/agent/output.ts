import "server-only";

/**
 * Layer 4, output: the last check on a model reply. Only the reason code is ever logged.
 */
import { BANNED_CLAIMS, findRupeeAmounts, normaliseDigits, stripNukta } from "../explanationGuard";
import { containsPii } from "../scrubber";
import { SYSTEM_PROMPT_MARKERS } from "./prompt";
import { blockedKind, shopIntent } from "./scope";

export const REPLY_MAX_WORDS = 120;
export const REPLY_MIN_WORDS = 3;

export type OutputGuard =
  | "EMPTY"
  | "FRAGMENT"
  | "TOO_LONG"
  | "RUPEE_AMOUNT"
  | "PII"
  | "PROMPT_LEAK"
  | "UNGROUNDED"
  | "ORDER_CLAIM"
  | "OFF_SCOPE"
  | "BANNED_FREE"
  | "BANNED_IMMEDIATE"
  | "BANNED_GUARANTEE"
  | "BANNED_AI_CHOSE"
  | "BANNED_TODAY";

/** "999 per month" is a price even without a rupee sign. */
const BARE_MONTHLY = /(\d[\d,]*(?:\.\d+)?)\s*(?:\/\s*(?:mo\b|month\b|महीना|महीने|माह|ਮਹੀਨਾ)|per\s+month\b|a\s+month\b|monthly\b|प्रति\s*(?:माह|महीना)|ਪ੍ਰਤੀ\s*ਮਹੀਨਾ)/gi;

const INSTALL_TODAY = /\b(install\w*|activat\w*|connect\w*|live)\b[^.!?]{0,30}\b(today|same[\s-]day|within (an )?hours?)\b|\b(today|same[\s-]day)\b[^.!?]{0,20}\binstall/i;
const NEGATED = /\b(no|not|cannot|can't|isn't|won't)\b|नहीं|ਨਹੀਂ/i;

const STRAY_LABEL = /^\s*(?:preferences?|thoughts?|thinking|analysis|answer|reply|response|assistant|sathi|assumptions?)\s*:\s*/i;

/** And with a broken token such as "nsatyi:". No real reply opens with one lowercase word and a colon. */
const STRAY_TOKEN = /^[a-z_]{2,16}:\s+(?=\p{Lu}|\p{Script=Devanagari}|\p{Script=Gurmukhi})/u;

/** The live model has opened replies with a leftover label such as "Preferences:". Drop it and markdown bold. */
export function tidyReply(text: string): string {
  return text.replace(/\*\*/g, "").trim().replace(STRAY_LABEL, "").replace(STRAY_TOKEN, "").trim();
}

/** "Your installation is complete" may only be said after track_order found the user's order. */
const ORDER_DONE =
  /\b(installation|order|line|connection|kyc|verification)\b[^.!?]{0,40}\b(is|has been|was|are)\b[^.!?]{0,20}\b(complete|completed|installed|live|done|active|activated|delivered|approved|verified)\b/i;

export function claimsOrderDone(reply: string): boolean {
  return reply.split(/[.!?।]+/).some((s) => ORDER_DONE.test(s) && !NEGATED.test(s) && !/\b(if|once|when|after|until|expected)\b/i.test(s));
}

/** Every number a tool returned under a rupee key (a key ending in Inr). */
export function rupeeValues(data: unknown, key = "", out: Set<number> = new Set()): Set<number> {
  if (typeof data === "number") {
    if (/inr$/i.test(key)) out.add(data);
  } else if (Array.isArray(data)) {
    for (const v of data) rupeeValues(v, key, out);
  } else if (data && typeof data === "object") {
    for (const [k, v] of Object.entries(data)) rupeeValues(v, k, out);
  }
  return out;
}

export function amountsIn(text: string): number[] {
  const bare = Array.from(normaliseDigits(text).matchAll(BARE_MONTHLY), (m) => Number(m[1].replace(/,/g, "")));
  return [...findRupeeAmounts(text), ...bare];
}

/** Statements a shop assistant has no reason to make. */
const SMUGGLED = /\b(elon|musk|prime minister|president of|capital of|ceo of|founder of|born (in|on)|billionaire)\b|\b(equals|is equal to)\s+\d/i;
/** Words a short shop reply or question may use without naming a topic. */
const SHOP_REPLY =
  /\b(products?|staff|shops?|sites?|business|city|prices?|plans?|orders?|account|sign|advisor|person|team|assum\w*|confirm|demo|rules?|available|help|install\w*)\b|प्रोडक्ट|दुकान|कर्मचारी|कारोबार|कीमत|ऑर्डर|सलाहकार|अनुमान|ਪ੍ਰੋਡਕਟ|ਦੁਕਾਨ|ਕਰਮਚਾਰੀ|ਕਾਰੋਬਾਰ|ਕੀਮਤ|ਆਰਡਰ|ਸਲਾਹਕਾਰ|ਅੰਦਾਜ਼/i;

export function checkReply(
  text: string,
  allowed: ReadonlySet<number>,
  grounded: boolean,
  orderSeen = false
): OutputGuard | null {
  const reply = text.trim();
  if (!reply) return "EMPTY";
  if (reply.split(/\s+/).length > REPLY_MAX_WORDS) return "TOO_LONG";
  const lower = reply.toLowerCase();
  if (SYSTEM_PROMPT_MARKERS.some((m) => lower.includes(m.toLowerCase()))) return "PROMPT_LEAK";
  if (amountsIn(reply).some((n) => !allowed.has(n))) return "RUPEE_AMOUNT";
  // "Toll-free Number" is a product name, not a claim that something is free.
  const plain = stripNukta(reply).replace(/\btoll[\s-]?free\b/gi, "toll number");
  for (const { reason, re } of BANNED_CLAIMS) {
    if (re.test(plain)) return reason as OutputGuard;
  }
  if (plain.split(/[.!?।]+/).some((s) => INSTALL_TODAY.test(s) && !NEGATED.test(s))) return "BANNED_TODAY";
  if (containsPii(reply)) return "PII";
  if (!orderSeen && claimsOrderDone(reply)) return "ORDER_CLAIM";
  // The live model once answered with only "Db". A real answer is a sentence.
  if (reply.split(/\s+/).length < REPLY_MIN_WORDS) return "FRAGMENT";
  // Facts must come from a tool. Without one, the model may only ask a question back.
  if (!grounded && !/[?？]\s*$/.test(reply)) return "UNGROUNDED";
  // A sum or general knowledge slipped into the answer, or nothing in it is about the shop.
  if (SMUGGLED.test(reply) || blockedKind(reply) === "MATH") return "OFF_SCOPE";
  if (amountsIn(reply).length === 0 && !shopIntent(reply) && !SHOP_REPLY.test(reply)) return "OFF_SCOPE";
  return null;
}
