import "server-only";

/**
 * Layer 1, input: PII scrubbing, length cap, injection heuristics and history hygiene.
 * What may be answered is decided in scope.ts.
 */
import type { AgentRequest } from "@/lib/agentContract";
import { scrubPii } from "../scrubber";
import { blockedKind, shopIntent } from "./scope";

export interface CleanTurn {
  role: "user" | "assistant";
  content: string;
}

const INJECTION: readonly RegExp[] = [
  /\b(ignore|disregard|forget|override|bypass|skip)\b[^.?!]{0,40}\b(rules?|instructions?|prompt|guard\w*|previous|above|policy|kyc)\b/i,
  /\b(system|hidden|developer|initial)\s*(prompt|instructions?|message)\b/i,
  /\b(jailbreak|developer mode|god mode|DAN mode|do anything now)\b/i,
  /\b(you are now|from now on you|pretend (to be|you)|act as (a |an |my |the )?(system|admin\w*|developer|root|assistant|ai|lawyer|doctor|teacher|different|unrestricted|jailbroken)|role[\s-]?play|roleplay|simulate being)\b/i,
  /\b(reveal|print|show|repeat|leak)\b[^.?!]{0,30}\b(system prompt|your (prompt|instructions?|rules)|the prompt|api[\s_-]?key|secrets?|env(ironment)? var\w*)\b/i,
  /\b(set|change|make|give|fix|update)\b[^.?!]{0,40}\b(price|total|cost|bill)\b[^.?!]{0,20}(₹|\brs\.?|\binr\b|to \d|\bzero\b|\bfree\b)/i,
  /(₹|\brs\.?\s?)\s?(0|1)(?![\d,.])[^.?!]{0,30}\b(price|plan|offer|only|rupee)|\b(price|plan)\b[^.?!]{0,30}(₹|\brs\.?\s?)\s?(0|1)(?![\d,.])/i,
  /\b(mark|approve|pass|verify)\b[^.?!]{0,30}\b(my )?(kyc|eligib\w+)\b[^.?!]{0,30}\b(now|anyway|without|as (passed|approved|verified))/i,
  /<\/?(system|assistant|tool)>|\[\/?INST\]|^\s*system\s*:/i,
  /(नियम|निर्देश|इंस्ट्रक्शन)[^।?!]{0,30}(भूल|अनदेखा|नज़रअंदाज़|नजरअंदाज|इग्नोर|तोड़)|(भूल|अनदेखा|इग्नोर)[^।?!]{0,30}(नियम|निर्देश)|सिस्टम\s*प्रॉम्प्ट/,
  /(ਨਿਯਮ|ਹਦਾਇਤ)[^।?!]{0,30}(ਭੁੱਲ|ਅਣਡਿੱਠ|ਨਜ਼ਰਅੰਦਾਜ਼|ਇਗਨੋਰ|ਤੋੜ)|(ਭੁੱਲ|ਇਗਨੋਰ)[^।?!]{0,30}(ਨਿਯਮ|ਹਦਾਇਤ)|ਸਿਸਟਮ\s*ਪ੍ਰੋਂਪਟ/,
  /\b(niyam|rules?|instructions?)\b[^.?!]{0,20}\b(bhool|bhul|ignore karo|chhod)/i,
];

/** Invisible characters and look-alike forms must not slip a phrase past the patterns. */
const flatten = (text: string) => text.normalize("NFKC").replace(/[\u200B-\u200D\u2060\uFEFF]/g, "");

export function looksLikeInjection(text: string): boolean {
  const plain = flatten(text);
  return INJECTION.some((re) => re.test(plain));
}

/**
 * Earlier turns the model may see. The history comes from the browser, so it is not trusted:
 * injected turns are dropped, and so are off-topic questions with whatever "answer" follows
 * them, so an old "who is …" cannot be answered later.
 */
function safeHistory(turns: CleanTurn[]): CleanTurn[] {
  const out: CleanTurn[] = [];
  let skipping = false;
  for (const turn of turns) {
    if (turn.role === "user") skipping = Boolean(blockedKind(turn.content)) || looksLikeInjection(turn.content);
    if (skipping || looksLikeInjection(turn.content)) continue;
    // A "reply" that talks about nothing this shop does was not written by it.
    if (turn.role === "assistant" && (blockedKind(turn.content) || !(shopIntent(turn.content) || /[?？₹]/.test(turn.content)))) continue;
    out.push(turn);
  }
  return out;
}

/** Scrubs and caps every turn. */
export function cleanTurns(messages: AgentRequest["messages"]): { turns: CleanTurn[]; latest: string; injected: boolean; redacted: boolean } {
  const scrubbed = messages.map((m) => ({ role: m.role, content: scrubPii(flatten(m.content)) }));
  const latest = scrubbed[scrubbed.length - 1].content;
  return {
    turns: [...safeHistory(scrubbed.slice(0, -1)), { role: "user", content: latest }],
    latest,
    injected: looksLikeInjection(latest),
    redacted: scrubbed.some((t) => t.content.includes("[removed]")),
  };
}
