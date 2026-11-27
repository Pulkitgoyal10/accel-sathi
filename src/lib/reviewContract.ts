import { z } from "zod";

/** Shapes shared by the console's review queue and its routes. */
export const REVIEW_ACTIONS = ["approve", "request_fix", "reject"] as const;
export const REVIEW_REASONS = ["unclear_image", "name_mismatch", "old_address_proof", "wrong_document"] as const;
export type ReviewAction = (typeof REVIEW_ACTIONS)[number];
export type ReviewReason = (typeof REVIEW_REASONS)[number];

const caseId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export const reviewActionSchema = z
  .strictObject({ id: caseId, action: z.enum(REVIEW_ACTIONS), reason: z.enum(REVIEW_REASONS).optional() })
  .refine((v) => v.action === "approve" || v.reason !== undefined, { message: "Choose a reason", path: ["reason"] });

export const reviewCaseIdSchema = caseId;

const summarySchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  ageDays: z.number().int(),
  ruleCodes: z.array(z.string()),
  demo: z.boolean(),
  /** Set only for the seeded demo persona, so a presenter can find the case. */
  persona: z.string().nullable(),
});

export const reviewQueueSchema = z.object({ ok: z.literal(true), count: z.number().int(), cases: z.array(summarySchema) });

export const reviewDetailSchema = z.object({
  ok: z.literal(true),
  case: summarySchema,
  docType: z.string().nullable(),
  fields: z.array(z.object({ name: z.string(), value: z.string(), confidence: z.number().nullable() })),
  history: z.array(z.object({ at: z.string(), action: z.string(), by: z.enum(["system", "reviewer"]) })),
});

export const auditStatusSchema = z.object({ ok: z.literal(true), intact: z.boolean(), entries: z.number().int(), checkedAt: z.string() });

export type ReviewQueueData = z.infer<typeof reviewQueueSchema>;
export type ReviewSummary = z.infer<typeof summarySchema>;
export type ReviewDetail = z.infer<typeof reviewDetailSchema>;
export type AuditStatus = z.infer<typeof auditStatusSchema>;
