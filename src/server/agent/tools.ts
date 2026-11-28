import "server-only";

/**
 * Layer 3, tools: an allow-list of read-only tools with Zod-validated arguments. Prices,
 * eligibility and offers come from src/domain over the catalogue. The only write is
 * start_handoff, which stores a reason code and a fixed, PII-free sentence.
 * Session data (the user ID) comes from the server context, never from the model's arguments.
 */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { FunctionDeclaration } from "@google/genai";
import type { AgentAction, AgentCard, AgentContext, AgentEvidence, AgentToolName } from "@/lib/agentContract";
import { AGENT_TOOL_NAMES, agentProfileSchema } from "@/lib/agentContract";
import type { Product } from "@/domain/catalogue";
import { evaluate, type BusinessProfile } from "@/domain/eligibility";
import { buildBundle, getProductPrice } from "@/domain/bundle";
import { quote } from "@/domain/quote";
import { getRule, RULE_REGISTRY } from "@/domain/rules";
import { evaluateOffers } from "@/domain/offers";
import { buildSearchIndex, searchProducts } from "@/lib/productSearch";
import { findProducts } from "@/domain/productTerms";
import { getCatalogue, getProductById } from "../data";
import { getOffers } from "../offers";
import { bundleOutcomes } from "../decisionTrace";
import { issueQuoteToken } from "../quoteIntegrity";
import { forUser } from "../account/forUser";
import { orderMilestones } from "../orders/milestones";
import type { AnyPgDb } from "../db/types";
import * as schema from "../db/schema";
import { logSafe } from "../logSafe";

export interface ToolContext {
  lang: "en" | "hi" | "pa";
  traceId: string;
  page: AgentContext;
  /** The signed-in account, from the verified session only. */
  account: () => Promise<{ db: AnyPgDb; userId: string } | null>;
  /** For handoff rows from guests. Null when no database is configured. */
  db: () => AnyPgDb | null;
  now: Date;
}

export interface ToolOutcome {
  /** What the model sees. Every rupee amount it may repeat is in here, under a key ending in Inr. */
  data: Record<string, unknown>;
  evidence: AgentEvidence;
  cards?: AgentCard[];
  actions?: AgentAction[];
}

interface Tool<A> {
  description: string;
  args: z.ZodType<A>;
  run(args: A, ctx: ToolContext): Promise<ToolOutcome>;
}

const define = <A>(tool: Tool<A>) => tool;

const productId = z.string().regex(/^P\d{2}$/);
/** The catalogue's own category names: the rules engine matches them exactly. */
export const AGENT_CATEGORIES = ["Connectivity", "Communication", "Cloud & Productivity", "Security", "IoT & Physical"] as const;
const categoryList = z.array(z.enum(AGENT_CATEGORIES)).max(5);
export const HANDOFF_REASONS = ["USER_ASKED", "AGENT_COULD_NOT_ANSWER", "KYC_HELP", "ORDER_HELP"] as const;

/** Fixed sentences: nothing the user typed is ever stored. */
export const HANDOFF_BRIEFS: Record<(typeof HANDOFF_REASONS)[number], string> = {
  USER_ASKED: "Ask Sathi: the visitor asked to talk to a person.",
  AGENT_COULD_NOT_ANSWER: "Ask Sathi: two or more questions in this chat were not answered.",
  KYC_HELP: "Ask Sathi: the visitor wants help with business verification.",
  ORDER_HELP: "Ask Sathi: the visitor wants help with an order.",
};

export function toDomainProfile(p: z.infer<typeof agentProfileSchema> = {}): BusinessProfile {
  return {
    segment: p.segment ?? "micro",
    employeeCount: p.employees ?? 5,
    numSites: p.sites ?? 1,
    cityTier: p.cityTier ?? 2,
    hasGstin: p.hasGstin ?? false,
    gstinStatus: null,
  };
}

/** What was assumed because the user did not say. The reply must not present it as their fact. */
function assumed(p: z.infer<typeof agentProfileSchema> = {}): string[] {
  return (["segment", "employees", "sites", "cityTier", "hasGstin"] as const).filter((k) => p[k] === undefined);
}

const card = (p: Product): AgentCard => ({
  productId: p.productId,
  name: p.productName,
  category: p.category,
  unit: p.unit,
  monthlyInr: Math.round(getProductPrice(p, "mid")),
});

const productFacts = (p: Product) => ({
  productId: p.productId,
  name: p.productName,
  category: p.category,
  description: p.description,
  unit: p.unit,
  monthlyPriceInr: Math.round(getProductPrice(p, "mid")),
  setupFeeInr: p.oneTimeSetupInr,
  minContractMonths: p.minContractMonths,
  typicalInstallDays: p.typicalInstallDays,
  requiresGstin: p.requiresGstin,
});

const productActions = (id: string): AgentAction[] => [
  { type: "view_product", productId: id },
  { type: "add_to_bundle", productId: id },
];

function mustProduct(id: string): Product {
  const p = getProductById(id);
  if (!p) throw new ToolError("unknown_product");
  return p;
}

export class ToolError extends Error {}

function priceBundle(profile: BusinessProfile, categories: string[], productIds: string[]) {
  const catalogue = getCatalogue();
  const bundle = productIds.length
    ? buildBundle(profile, { productIds }, { catalogue, priceMode: "mid" })
    : buildBundle(profile, { categories: categories.length ? categories : ["Connectivity"] }, { catalogue, priceMode: "mid" });
  return { catalogue, bundle, priced: quote(bundle) };
}

const quoteArgs = z.object({
  profile: agentProfileSchema.optional(),
  needs: categoryList
    .optional()
    .describe(
      "Categories needed. Connectivity covers internet and mobile SIMs; Communication covers calling and numbers; IoT & Physical covers CCTV and tracking; Security covers firewall and safe Wi-Fi. Default: Connectivity."
    ),
  productIds: z.array(productId).max(8).optional().describe("Price exactly these products instead."),
});

export const AGENT_TOOLS = {
  search_products: define({
    description:
      "Look up products by name or feature words (use English words). Up to 3 matches with list prices. Results are NOT ordered by price and say nothing about what suits a business: never call one the cheapest.",
    args: z.object({ query: z.string().min(1).max(500) }),
    async run({ query }) {
      const catalogue = getCatalogue();
      const index = buildSearchIndex(catalogue.map((p) => ({ productId: p.productId, name: p.productName, category: p.category, highlights: [p.description] })));
      // The shop vocabulary first (it keeps its best match first), fuzzy catalogue search second.
      const named = findProducts(query).productIds;
      const ids = (named.length ? named : (searchProducts(index, query) ?? [])).slice(0, 3);
      const found = ids.map(mustProduct);
      return {
        data: { products: found.map(productFacts) },
        evidence: { tool: "search_products", summary: `Catalogue search: ${found.length} product(s)` },
        cards: found.map(card),
        actions: found[0] ? productActions(found[0].productId) : [],
      };
    },
  }),

  get_product: define({
    description: "Facts and list price of one product by ID (P01 to P25).",
    args: z.object({ productId }),
    async run({ productId: id }) {
      const p = mustProduct(id);
      return {
        data: { product: productFacts(p) },
        evidence: { tool: "get_product", summary: `Catalogue: ${p.productName}` },
        cards: [card(p)],
        actions: productActions(id),
      };
    },
  }),

  check_eligibility: define({
    description: "Run the eligibility rules for one product and a business profile.",
    args: z.object({ productId, profile: agentProfileSchema.optional() }),
    async run(args) {
      const p = mustProduct(args.productId);
      const result = evaluate(p, toDomainProfile(args.profile));
      const failed = result.reasons.filter((r) => !r.passed);
      const ruleIds = (failed.length ? failed : result.reasons).map((r) => r.ruleId);
      return {
        data: {
          product: p.productName,
          eligible: result.eligible,
          reasons: result.reasons.map((r) => ({ ruleId: r.ruleId, passed: r.passed, message: r.message })),
          assumedFields: assumed(args.profile),
        },
        evidence: {
          tool: "check_eligibility",
          summary: `${p.productName}: ${result.eligible ? "eligible" : "not eligible"}`,
          ruleIds: Array.from(new Set(ruleIds)).slice(0, 4),
        },
        cards: [card(p)],
        actions: result.eligible ? productActions(p.productId) : [{ type: "view_product" as const, productId: p.productId }],
      };
    },
  }),

  build_quote: define({
    description:
      "Recommend and price a bundle with the rules engine. Use it for every question about which plan or internet to take, what suits a shop or business, or the cheapest or total price. The only source of a bundle total.",
    args: quoteArgs,
    async run(args, ctx) {
      const profile = toDomainProfile(args.profile);
      const { catalogue, bundle, priced } = priceBundle(profile, args.needs ?? [], args.productIds ?? []);
      if (bundle.items.length === 0) {
        return {
          data: { items: [], held: bundle.held.map((h) => h.productName), note: "No eligible bundle for this profile." },
          evidence: { tool: "build_quote", summary: "No eligible bundle", traceId: ctx.traceId },
        };
      }
      const outcomes = bundleOutcomes(bundle, profile, catalogue);
      await issueQuoteToken(bundle, profile, outcomes, ctx.traceId);
      const ids = bundle.items.map((i) => i.productId);
      return {
        data: {
          items: bundle.items.map((i) => ({ productId: i.productId, name: i.productName, quantity: i.quantity, monthlyInr: i.totalMonthlyInr })),
          monthlyTotalInr: priced.monthlyTotalInr,
          setupFeeInr: priced.oneTimeSetupInr,
          yearlyPlanMonthlyInr: priced.yearlyPlan.monthlyEquivalentInr,
          contractMonths: priced.contractMonths,
          gst: "Prices are before GST.",
          held: bundle.held.map((h) => h.productName),
          assumedFields: assumed(args.profile),
        },
        evidence: {
          tool: "build_quote",
          summary: `Price · rule engine · ₹${priced.monthlyTotalInr.toLocaleString("en-IN")}/month`,
          traceId: ctx.traceId,
          ruleIds: Array.from(new Set(priced.receipt.lines.flatMap((l) => l.ruleIds))).slice(0, 6),
        },
        cards: ids.slice(0, 4).map((id) => card(mustProduct(id))),
        actions: [{ type: "open_quote", productIds: ids.slice(0, 12) }, { type: "view_product", productId: ids[0] }],
      };
    },
  }),

  explain_rule: define({
    description: `What one rule checks, by rule ID. Use it for questions about verification documents (start with KYC_DOC_PRESENT) or why a check failed. IDs: ${RULE_REGISTRY.map((r) => `${r.id} (${r.title})`).join("; ")}.`,
    args: z.object({ ruleId: z.string().max(40) }),
    async run({ ruleId }) {
      const rule = getRule(ruleId);
      if (!rule) throw new ToolError("unknown_rule");
      return {
        data: { ruleId: rule.id, version: rule.version, title: rule.title, checks: rule.checks, basis: `${rule.basis} (illustrative)` },
        evidence: { tool: "explain_rule", summary: `Rule ${rule.id} v${rule.version}: ${rule.title}`.slice(0, 200), ruleIds: [rule.id] },
      };
    },
  }),

  compare_products: define({
    description: "List facts and prices of 2 or 3 products side by side.",
    args: z.object({ productIds: z.array(productId).min(2).max(3) }),
    async run({ productIds }) {
      const products = productIds.map(mustProduct);
      return {
        data: { products: products.map(productFacts) },
        evidence: { tool: "compare_products", summary: `Catalogue comparison: ${products.map((p) => p.productName).join(", ")}`.slice(0, 200) },
        cards: products.map(card),
        actions: products.slice(0, 3).map((p) => ({ type: "view_product" as const, productId: p.productId })),
      };
    },
  }),

  get_offers: define({
    description: "Offers that apply to the bundle the rules engine would price for this profile.",
    args: quoteArgs,
    async run(args, ctx) {
      const profile = toDomainProfile(args.profile);
      const { bundle, priced } = priceBundle(profile, args.needs ?? [], args.productIds ?? []);
      const offers = evaluateOffers(await getOffers(), {
        profile,
        items: bundle.items.map((i) => ({ productId: i.productId, category: i.category })),
        quote: priced,
        maxTypicalInstallDays: bundle.maxTypicalInstallDays,
        now: ctx.now,
      });
      return {
        data: {
          bundleMonthlyTotalInr: priced.monthlyTotalInr,
          offers: offers.map((o) => ({
            title: o.title?.[ctx.lang] ?? o.kind,
            kind: o.kind,
            demoOffer: o.demo,
            savingInr: o.amountInr,
            percent: o.percent,
            orderBy: o.orderBy,
            ruleId: o.ruleId,
          })),
          assumedFields: assumed(args.profile),
        },
        evidence: {
          tool: "get_offers",
          summary: `Offers · rules · ${offers.length} apply`,
          ruleIds: offers.flatMap((o) => (o.ruleId ? [o.ruleId] : [])),
        },
        actions: bundle.items.length ? [{ type: "open_quote", productIds: bundle.items.map((i) => i.productId).slice(0, 12) }] : [],
      };
    },
  }),

  track_order: define({
    description: "Status and installation dates of the signed-in user's own order. Omit orderId for their latest order.",
    args: z.object({ orderId: z.string().regex(/^[A-Za-z0-9-]{1,64}$/).optional() }),
    async run(args, ctx) {
      const account = await ctx.account();
      if (!account) {
        return {
          data: { signedIn: false, note: "The user must sign in to see an order." },
          evidence: { tool: "track_order", summary: "Order status needs sign-in" },
          actions: [{ type: "sign_in" }],
        };
      }
      const mine = forUser(account.db, account.userId);
      const wanted = args.orderId ?? ctx.page.orderId;
      const id = wanted ?? (await mine.orders())[0]?.id;
      // Another user's order and a made-up ID look the same: not found.
      const found = id ? await mine.order(id).catch(() => null) : null;
      if (!found) {
        return {
          data: { signedIn: true, found: false },
          evidence: { tool: "track_order", summary: "Order not found in this account" },
        };
      }
      return {
        data: {
          found: true,
          status: found.order.status,
          totalInr: Math.round(found.order.totalPaise / 100),
          expectedDates: orderMilestones(found.order.details, found.items),
          simulated: "Installation progress in this demo is simulated.",
        },
        evidence: { tool: "track_order", summary: `Your order · status ${found.order.status} · Simulated` },
        actions: [{ type: "open_order", orderId: found.order.id }],
      };
    },
  }),

  start_handoff: define({
    description: "Ask for a human advisor. Only when the user asks for a person.",
    args: z.object({ reason: z.enum(HANDOFF_REASONS) }),
    async run({ reason }, ctx) {
      const account = await ctx.account();
      const db = account?.db ?? ctx.db();
      let recorded = false;
      if (db) {
        try {
          await db.insert(schema.handoffs).values({ id: randomUUID(), userId: account?.userId ?? null, reasonCode: reason, brief: HANDOFF_BRIEFS[reason] });
          recorded = true;
        } catch (error) {
          logSafe.error("handoff could not be stored", error);
        }
      }
      return {
        data: { recorded, simulated: "Simulated: no call is made in this demo." },
        evidence: { tool: "start_handoff", summary: `Advisor request ${recorded ? "recorded" : "noted"} · ${reason} · Simulated` },
      };
    },
  }),
} as unknown as Record<AgentToolName, Tool<unknown>>;

export function isToolName(name: string): name is AgentToolName {
  return (AGENT_TOOL_NAMES as readonly string[]).includes(name);
}

/** Function declarations for the model, generated from the same Zod schemas that validate calls. */
export function toolDeclarations(): FunctionDeclaration[] {
  return AGENT_TOOL_NAMES.map((name) => {
    const { $schema: _unused, ...parameters } = z.toJSONSchema(AGENT_TOOLS[name].args, { io: "input" }) as Record<string, unknown>;
    return { name, description: AGENT_TOOLS[name].description, parametersJsonSchema: parameters };
  });
}

export type ToolCallResult = { ok: true; outcome: ToolOutcome } | { ok: false; error: "unknown_tool" | "invalid_arguments" | "unknown_product" | "unknown_rule" | "tool_failed" };

export async function runTool(name: string, args: unknown, ctx: ToolContext): Promise<ToolCallResult> {
  if (!isToolName(name)) return { ok: false, error: "unknown_tool" };
  const parsed = AGENT_TOOLS[name].args.safeParse(args ?? {});
  if (!parsed.success) return { ok: false, error: "invalid_arguments" };
  try {
    return { ok: true, outcome: await AGENT_TOOLS[name].run(parsed.data, ctx) };
  } catch (error) {
    if (error instanceof ToolError) return { ok: false, error: error.message as "unknown_product" | "unknown_rule" };
    logSafe.error(`agent tool ${name} failed`, error);
    return { ok: false, error: "tool_failed" };
  }
}
