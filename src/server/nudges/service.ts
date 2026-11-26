import "server-only";
import { consentNeeded, evaluateNudge, isRequired, type NudgeMoment, type NudgeRule, type NudgeState } from "@/domain/nudges";
import { cached } from "@/server/cache";
import { getRedis } from "@/server/redis";
import { hasConsent } from "../auth/consent";
import type { AnyPgDb } from "../db/types";
import { mongoCollections } from "../mongo/collections";
import { latestQuote } from "../quotes/savedQuotes";

const RULES_TTL_S = 300;

let ruleOverride: NudgeRule[] | undefined;
/** Tests only. */
export function _setNudgeRulesForTests(rules: NudgeRule[] | undefined): void {
  ruleOverride = rules;
}

/** The rules from Mongo, cached for five minutes. */
async function loadRules(): Promise<NudgeRule[]> {
  if (ruleOverride) return ruleOverride;
  return cached(
    "nudge:rules:v1",
    RULES_TTL_S,
    async () => {
      const { nudgeRules } = await mongoCollections();
      return (await nudgeRules.raw.find({}, { projection: { _id: 0 } }).toArray()) as NudgeRule[];
    },
    { tags: ["nudge-rules"] }
  );
}

// ---- cooldown: nudge:{userId}:{ruleId}. Redis when configured, else this instance's memory ----
const memory = new Map<string, number>();
const keyOf = (userId: string, ruleId: string) => `nudge:${userId}:${ruleId}`;

export function _resetNudgeCooldownsForTests(): void {
  memory.clear();
}

/** Forgets one user's cooldowns (account deletion, or saved progress switched off). */
export async function clearNudgeCooldowns(userId: string): Promise<void> {
  const prefix = keyOf(userId, "");
  for (const key of [...memory.keys()]) if (key.startsWith(prefix)) memory.delete(key);
  const redis = getRedis();
  if (!redis) return;
  // If the rules cannot be read, the keys still expire on their own cooldown.
  const rules = await loadRules().catch(() => []);
  if (rules.length > 0) await redis.del(...rules.map((r) => keyOf(userId, r.id)));
}

function memoryHas(key: string): boolean {
  const until = memory.get(key);
  if (until !== undefined && until <= Date.now()) memory.delete(key);
  return memory.has(key);
}

async function isCooling(key: string): Promise<boolean> {
  const redis = getRedis();
  if (redis) {
    try {
      return (await redis.get(key)) !== null;
    } catch {
      // Redis down: this instance's memory still stops a repeat.
    }
  }
  return memoryHas(key);
}

/** Starts the cooldown. False means another request claimed it first, so this one must stay quiet. */
async function claim(key: string, seconds: number): Promise<boolean> {
  if (seconds <= 0) return true;
  const redis = getRedis();
  if (redis) {
    try {
      const set = await redis.set(key, "1", { nx: true, ex: seconds });
      if (set !== null) memory.set(key, Date.now() + seconds * 1000);
      return set !== null;
    } catch {
      // Fall through to memory.
    }
  }
  if (memoryHas(key)) return false;
  memory.set(key, Date.now() + seconds * 1000);
  return true;
}

export interface Visitor {
  /** Session user id: an anonymous guest or an account. */
  userId: string;
  signedIn: boolean;
}

export interface NudgeRequest {
  moments: NudgeMoment[];
  addonChanges: number;
  secondsOnQuote: number;
  orderPlaced: boolean;
}

export interface NudgeAnswer {
  id: string;
  required: boolean;
  /** For the return banner: the saved quote's monthly total. */
  amountInr?: number;
}

/** Gathers the facts, asks the pure function, and starts the cooldown of the rule it picks. */
export async function decideNudge(db: AnyPgDb, visitor: Visitor, req: NudgeRequest): Promise<NudgeAnswer | null> {
  const rules = (await loadRules()).filter((r) => r.channel === "in_app" && (req.moments as string[]).includes(r.trigger.event));
  if (rules.length === 0) return null;

  // The ledger is only read when a rule needs it. A guest has no consents.
  const consents: string[] = [];
  for (const purpose of new Set(rules.map(consentNeeded))) {
    if (purpose === "save_progress" || purpose === "notifications") {
      if (visitor.signedIn && (await hasConsent(db, visitor.userId, purpose))) consents.push(purpose);
    }
  }
  const saved = visitor.signedIn && consents.includes("save_progress") ? await latestQuote(db, visitor.userId, new Date()) : null;

  const state: NudgeState = {
    signedIn: visitor.signedIn,
    orderPlaced: req.orderPlaced,
    addonChanges: req.addonChanges,
    secondsOnQuote: req.secondsOnQuote,
    hasSavedQuote: saved !== null,
  };
  const coolingDown: string[] = [];
  for (const r of rules) if (await isCooling(keyOf(visitor.userId, r.id))) coolingDown.push(r.id);

  const id = evaluateNudge({ rules, events: req.moments, state, consents, coolingDown });
  if (!id) return null;
  const rule = rules.find((r) => r.id === id)!;
  const required = isRequired(rule);
  if (!required && !(await claim(keyOf(visitor.userId, id), rule.cooldown))) return null;
  return {
    id,
    required,
    ...(rule.trigger.event === "return_visit" && saved ? { amountInr: saved.monthlyTotalPaise / 100 } : {}),
  };
}
