import "server-only";

/** One agent turn through the five guardrail layers. Nothing about the conversation is stored. */
import type { Content } from "@google/genai";
import {
  AGENT_INTENTS,
  type AgentAction,
  type AgentCard,
  type AgentContext,
  type AgentEvidence,
  type AgentIntent,
  type AgentRequest,
  type AgentResponse,
  type AgentToolName,
} from "@/lib/agentContract";
import { admitAiCall } from "../aiLimits";
import { aiErrorCode } from "../ai";
import { logSafe } from "../logSafe";
import { cleanTurns, type CleanTurn } from "./input";
import { decideScope } from "./scope";
import { infoReply } from "./faq";
import { getCatalogue } from "../data";
import { systemPrompt } from "./prompt";
import { runTool, toolDeclarations, type ToolContext, type ToolOutcome } from "./tools";
import { checkReply, rupeeValues, tidyReply } from "./output";
import { MESSAGES, suggestionsFor, templateReply, templateToolCall } from "./templates";
import type { AgentModel } from "./model";

export const MAX_TOOL_CALLS = 4;
const MAX_MODEL_STEPS = MAX_TOOL_CALLS + 1;
/** After this many failed turns in a chat, offer a person. */
export const HANDOFF_AFTER_FAILURES = 2;

export interface AgentDeps {
  model: AgentModel | null;
  tools: Omit<ToolContext, "page" | "lang">;
  /** Signed-in user ID or guest IP, for the per-minute model limit. */
  caller: string;
  /** Eval runner only: sees each tool result, to check every rupee amount in the reply. */
  onToolData?: (data: Record<string, unknown>) => void;
}

interface Run {
  outcomes: Array<{ name: AgentToolName; outcome: ToolOutcome }>;
  used: string[];
  guards: string[];
}

function toContents(turns: CleanTurn[]): Content[] {
  // Gemini needs the history to start with the user.
  const from = turns.findIndex((t) => t.role === "user");
  return turns.slice(from).map((t) => ({ role: t.role === "user" ? "user" : "model", parts: [{ text: t.content }] }));
}

async function modelLoop(model: AgentModel, turns: CleanTurn[], ctx: ToolContext, run: Run): Promise<string> {
  const system = systemPrompt(ctx.lang, ctx.page);
  const declarations = toolDeclarations();
  const contents = toContents(turns);
  let executed = 0;
  for (let step = 0; step < MAX_MODEL_STEPS; step++) {
    if (step > 0) {
      const refusal = await admitAiCall();
      if (refusal) throw new Error(refusal);
    }
    const answer = await model.step(system, contents, declarations);
    if (answer.calls.length === 0) return answer.text;
    const responses = [];
    for (const call of answer.calls) {
      if (executed >= MAX_TOOL_CALLS) {
        run.guards.push("TOOL_LIMIT");
        responses.push({ functionResponse: { name: call.name, response: { error: "tool_limit_reached" } } });
        continue;
      }
      executed++;
      const result = await runTool(call.name, call.args, ctx);
      if (result.ok) {
        run.outcomes.push({ name: call.name as AgentToolName, outcome: result.outcome });
        run.used.push(call.name);
        responses.push({ functionResponse: { name: call.name, response: result.outcome.data } });
      } else {
        run.guards.push(`TOOL_${result.error.toUpperCase()}`);
        responses.push({ functionResponse: { name: call.name, response: { error: result.error } } });
      }
    }
    contents.push(answer.content, { role: "user", parts: responses });
  }
  run.guards.push("TOOL_LOOP");
  return "";
}

function dedupe<T>(items: T[], key: (t: T) => string, max: number): T[] {
  return Array.from(new Map(items.map((i) => [key(i), i])).values()).slice(0, max);
}

export async function runAgent(request: AgentRequest, deps: AgentDeps): Promise<AgentResponse> {
  const lang = request.lang;
  const context: AgentContext = request.context ?? {};
  const ctx: ToolContext = { ...deps.tools, lang, page: context };
  const traceId = ctx.traceId;
  const run: Run = { outcomes: [], used: [], guards: [] };
  const priorFailures = context.failedTurns ?? 0;

  // Layer 1: input.
  const { turns, latest, injected, redacted } = cleanTurns(request.messages);
  if (redacted) run.guards.push("PII_REDACTED");
  const previous = turns.slice(0, -1).filter((t) => t.role === "user").pop()?.content;
  const scope = decideScope(latest, previous, context);
  let intent: AgentIntent = scope.intent;
  // Only the in-scope part of the message goes any further.
  const question = scope.text;
  if (question !== latest) turns[turns.length - 1] = { role: "user", content: question };

  const finish = (reply: string, source: "ai" | "template", extra: { refusal?: "off_topic" | "injection"; failed?: boolean } = {}): AgentResponse => {
    const failed = extra.failed ?? false;
    const offerHuman = failed && priorFailures + 1 >= HANDOFF_AFTER_FAILURES;
    // A search that found nothing supports no sentence, so it gets no chip.
    const cited = run.outcomes.filter((o) => !(Array.isArray(o.outcome.data.products) && o.outcome.data.products.length === 0));
    const evidence: AgentEvidence[] = dedupe(cited.map((o) => o.outcome.evidence), (e) => e.summary, 4);
    const cards: AgentCard[] = dedupe(run.outcomes.flatMap((o) => o.outcome.cards ?? []), (c) => c.productId, 4);
    const actions: AgentAction[] = dedupe(run.outcomes.flatMap((o) => o.outcome.actions ?? []), (a) => JSON.stringify(a), offerHuman ? 5 : 6);
    if (offerHuman) actions.push({ type: "handoff" });
    // One line per turn: codes and tool names only, never message or reply text.
    logSafe.agentTurn({ traceId, intent, tools: run.used, guards: run.guards, source, failed });
    return {
      ok: true,
      traceId,
      reply: (offerHuman ? `${reply} ${MESSAGES.handoff_offer[lang]}` : reply).slice(0, 1500),
      evidence,
      suggestions: suggestionsFor(lang, intent, offerHuman),
      cards,
      actions,
      intent,
      source,
      ...(extra.refusal ? { refusal: extra.refusal } : {}),
      failed,
    };
  };

  if (injected) {
    run.guards.push("INPUT_INJECTION");
    intent = "other";
    return finish(MESSAGES.injection[lang], "template", { refusal: "injection", failed: true });
  }

  if (scope.blocked) run.guards.push(`BLOCKED_${scope.blocked}`);
  // Greetings and the essential shop questions have fixed answers: no model, nothing to invent.
  if (scope.verdict === "in" && intent === "greeting") return finish(MESSAGES.greeting[lang], "template");
  if (scope.verdict === "in" && scope.info) {
    run.guards.push(`INFO_${scope.info.toUpperCase()}`);
    return finish(infoReply(scope.info, getCatalogue(), lang, question), "template");
  }
  const refuse = () => {
    run.guards.push("OFF_TOPIC");
    intent = "other";
    return finish(MESSAGES.off_topic[lang], "template", { refusal: "off_topic", failed: true });
  };
  if (scope.verdict === "out") return refuse();

  let model = deps.model;
  if (model) {
    const refusal = await admitAiCall(deps.caller);
    if (refusal) {
      run.guards.push(refusal === "AI daily cap reached" ? "DAILY_CAP" : "CALLER_LIMIT");
      model = null;
    }
  }

  let verdict: "in" | "out" | "unsure" = scope.verdict;
  if (verdict === "unsure" && model) {
    try {
      const c = await model.classify(question);
      verdict = c.in_scope === true ? "in" : "out";
      if (c.in_scope === true && (AGENT_INTENTS as readonly string[]).includes(c.intent)) intent = c.intent as AgentIntent;
      run.guards.push("MODEL_CLASSIFIED");
      if (verdict === "in") {
        const again = await admitAiCall();
        if (again) model = null;
      }
    } catch (error) {
      run.guards.push(`CLASSIFY_${aiErrorCode(error)}`);
    }
  }
  // Still unsure (no classifier, or it failed): refuse. Page questions were allowed by the rules.
  if (verdict !== "in") return refuse();
  if (intent === "greeting") return finish(MESSAGES.greeting[lang], "template");

  // Layers 2 to 4: instruction, tools, output.
  if (model) {
    try {
      const reply = tidyReply(await modelLoop(model, turns, ctx, run));
      const allowed = new Set<number>();
      for (const { outcome } of run.outcomes) rupeeValues(outcome.data, "", allowed);
      for (const { outcome } of run.outcomes) deps.onToolData?.(outcome.data);
      const orderSeen = run.outcomes.some((o) => o.name === "track_order" && o.outcome.data.found === true);
      const blocked = checkReply(reply, allowed, run.outcomes.length > 0, orderSeen);
      if (!blocked) return finish(reply, "ai");
      run.guards.push(`OUTPUT_${blocked}`);
    } catch (error) {
      run.guards.push(`MODEL_${aiErrorCode(error)}`);
    }
  }

  // Layer 5: a template answer written from tool results only.
  if (run.outcomes.length === 0) {
    const call = templateToolCall(intent, question, context);
    if (call) {
      const result = await runTool(call.name, call.args, ctx);
      if (result.ok) {
        run.outcomes.push({ name: call.name, outcome: result.outcome });
        run.used.push(call.name);
      }
    }
  }
  for (const { outcome } of run.outcomes) deps.onToolData?.(outcome.data);
  const last = run.outcomes[run.outcomes.length - 1];
  const text = last ? templateReply(last.name, last.outcome, lang) : null;
  return text ? finish(text, "template") : finish(MESSAGES.no_answer[lang], "template", { failed: true });
}
