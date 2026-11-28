import { z } from "zod";

/** POST /api/agent request and response, shared by the route and the Ask Sathi sheet. */

export const AGENT_MAX_TURNS = 8;
export const AGENT_MAX_CHARS = 500;
export const AGENT_MAX_BODY_BYTES = 24 * 1024; // 8 turns of 500 Hindi or Punjabi characters

export const AGENT_INTENTS = [
  "greeting",
  "plan",
  "product",
  "eligibility",
  "compare",
  "rule",
  "kyc",
  "order",
  "offer",
  "handoff",
  "info",
  "other",
] as const;
export type AgentIntent = (typeof AGENT_INTENTS)[number];

export const AGENT_TOOL_NAMES = [
  "search_products",
  "get_product",
  "check_eligibility",
  "build_quote",
  "explain_rule",
  "compare_products",
  "get_offers",
  "track_order",
  "start_handoff",
] as const;
export type AgentToolName = (typeof AGENT_TOOL_NAMES)[number];

const productId = z.string().regex(/^P\d{2}$/);
const ruleId = z.string().regex(/^[A-Z][A-Z0-9_]{1,39}$/);

export const agentProfileSchema = z.object({
  segment: z.enum(["micro", "prof", "multi", "mfg"]).optional(),
  employees: z.number().int().min(1).max(10000).optional(),
  sites: z.number().int().min(1).max(1000).optional(),
  cityTier: z.union([z.literal(1), z.literal(2)]).optional(),
  hasGstin: z.boolean().optional(),
});
export type AgentProfile = z.infer<typeof agentProfileSchema>;

/** What the page already knows. IDs and enums only: no free text reaches the prompt this way. */
export const agentContextSchema = z
  .object({
    page: z.enum(["home", "product", "advisor", "kyc", "order", "cart", "other"]).optional(),
    productId: productId.optional(),
    orderId: z.string().regex(/^[A-Za-z0-9-]{1,64}$/).optional(),
    profile: agentProfileSchema.optional(),
    /** KYC rule IDs that did not pass, from the page's own check result. */
    ruleIds: z.array(ruleId).max(8).optional(),
    /** Failed turns so far in this chat (kept by the browser; nothing is stored here). */
    failedTurns: z.number().int().min(0).max(20).optional(),
  })
  .strict();
export type AgentContext = z.infer<typeof agentContextSchema>;

export const agentRequestSchema = z
  .object({
    messages: z
      .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(AGENT_MAX_CHARS) }).strict())
      .min(1)
      .max(AGENT_MAX_TURNS),
    lang: z.enum(["en", "hi", "pa"]).default("en"),
    context: agentContextSchema.optional(),
  })
  .strict()
  .refine((r) => r.messages[r.messages.length - 1]?.role === "user", { message: "The last message must be from the user." });
export type AgentRequest = z.infer<typeof agentRequestSchema>;

export const agentEvidenceSchema = z.object({
  tool: z.enum(AGENT_TOOL_NAMES),
  summary: z.string().max(200),
  traceId: z.string().optional(),
  ruleIds: z.array(z.string()).optional(),
});
export type AgentEvidence = z.infer<typeof agentEvidenceSchema>;

export const agentCardSchema = z.object({
  productId,
  name: z.string(),
  category: z.string(),
  unit: z.string(),
  /** The catalogue's mid price, per unit per month, before GST. */
  monthlyInr: z.number().int().min(0),
});
export type AgentCard = z.infer<typeof agentCardSchema>;

/** Buttons the USER may tap. The agent never performs them. */
export const agentActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("view_product"), productId }),
  z.object({ type: z.literal("add_to_bundle"), productId }),
  z.object({ type: z.literal("open_quote"), productIds: z.array(productId).min(1).max(12) }),
  z.object({ type: z.literal("open_order"), orderId: z.string() }),
  z.object({ type: z.literal("sign_in") }),
  z.object({ type: z.literal("handoff") }),
]);
export type AgentAction = z.infer<typeof agentActionSchema>;

export const agentResponseSchema = z.object({
  ok: z.literal(true),
  traceId: z.string(),
  reply: z.string().min(1).max(1500),
  evidence: z.array(agentEvidenceSchema).max(4),
  suggestions: z.array(z.string()).max(3),
  cards: z.array(agentCardSchema).max(4),
  actions: z.array(agentActionSchema).max(6),
  intent: z.enum(AGENT_INTENTS),
  source: z.enum(["ai", "template"]),
  /** Set when the question was declined. */
  refusal: z.enum(["off_topic", "injection"]).optional(),
  /** True when this turn did not give the user an answer. */
  failed: z.boolean(),
});
export type AgentResponse = z.infer<typeof agentResponseSchema>;
