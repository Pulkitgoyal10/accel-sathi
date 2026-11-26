/**
 * The Ask Sathi chat in this browser tab: sessionStorage only, nothing is stored on the server.
 * Pages open the sheet with openAskSathi(), passing IDs and rule codes, never typed personal data.
 */
import { AGENT_MAX_CHARS, AGENT_MAX_TURNS, agentResponseSchema, type AgentContext, type AgentRequest, type AgentResponse } from "@/lib/agentContract";

export const ASK_OPEN_EVENT = "accel:ask-sathi";
export const ASK_CHAT_KEY = "accel_sathi_chat_v1";
const MAX_STORED = 20;

export interface AskOpenDetail {
  context?: AgentContext;
  /** Put in the input box. */
  prefill?: string;
  /** Sent straight away: used by buttons whose label is the question. */
  send?: string;
}

export type ChatEntry = { role: "user"; text: string } | { role: "assistant"; text: string; answer: AgentResponse };

export function openAskSathi(detail: AskOpenDetail = {}): void {
  window.dispatchEvent(new CustomEvent<AskOpenDetail>(ASK_OPEN_EVENT, { detail }));
}

export function readChat(): ChatEntry[] {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(ASK_CHAT_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((e): ChatEntry[] => {
      if (typeof e?.text !== "string") return [];
      if (e.role === "user") return [{ role: "user", text: e.text }];
      const answer = agentResponseSchema.safeParse(e.answer);
      return e.role === "assistant" && answer.success ? [{ role: "assistant", text: e.text, answer: answer.data }] : [];
    });
  } catch {
    return [];
  }
}

export function writeChat(chat: ChatEntry[]): void {
  try {
    sessionStorage.setItem(ASK_CHAT_KEY, JSON.stringify(chat.slice(-MAX_STORED)));
  } catch {
    // Storage unavailable: the chat lasts until the sheet's page is left.
  }
}

/** Failed turns at the end of the chat, in a row. */
export function failedTurns(chat: ChatEntry[]): number {
  let n = 0;
  for (let i = chat.length - 1; i >= 0; i--) {
    const e = chat[i];
    if (e.role !== "assistant") continue;
    if (!e.answer.failed) break;
    n++;
  }
  return n;
}

export function toRequest(chat: ChatEntry[], lang: AgentRequest["lang"], context: AgentContext): AgentRequest {
  return {
    messages: chat.slice(-AGENT_MAX_TURNS).map((e) => ({ role: e.role, content: e.text.slice(0, AGENT_MAX_CHARS) })),
    lang,
    context: { ...context, failedTurns: Math.min(failedTurns(chat), 20) },
  };
}

/** What the address says about the page. */
export function contextForPath(pathname: string): AgentContext {
  const product = pathname.match(/^\/products\/(P\d{2})/)?.[1];
  if (product) return { page: "product", productId: product };
  const order = pathname.match(/^\/order\/([A-Za-z0-9-]{1,64})/)?.[1];
  if (order) return { page: "order", orderId: order };
  if (pathname === "/") return { page: "home" };
  if (pathname === "/cart") return { page: "cart" };
  return { page: "other" };
}
