/**
 * Postgres (Neon) system of record. Blueprint §3.1.
 * - Money is integer paise.
 * - Tables that can hold seeded rows carry `source` ('live' by default, 'seed' for demo data),
 *   so seed rows are removable in one command.
 * - users, sessions, accounts and verifications follow Better Auth's table definitions (V3a).
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const id = () => text("id").primaryKey();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const source = () => text("source").notNull().default("live");

export const ORDER_STATUSES = ["PENDING", "PAID", "CONFIRMED", "INSTALLING", "LIVE", "CANCELLED"] as const;
// order_processing is recorded when an order is placed. It has no switch: deleting the account removes the orders.
// kyc_review is recorded the same way when a signed-in user has a document read: it has no switch either.
export const CONSENT_PURPOSES = ["save_progress", "notifications", "marketing", "analytics", "order_processing", "kyc_review"] as const;
export const PAYMENT_METHODS = ["upi_qr", "upi_id", "autopay", "card_test"] as const;
export const KYC_STATUSES = ["PASSED", "NEEDS_REVIEW", "FAILED"] as const;

// ---- Better Auth 1.7 (core + anonymous + emailOTP), plural table names, plus our own user columns ----
// Better Auth never sees a real email or phone number: `email` holds a stand-in
// "<hashLookup>@pii.invalid" (see src/server/auth/contact.ts). The real values are only in *Enc.
export const users = pgTable(
  "users",
  {
    id: id(),
    name: text("name").notNull().default(""),
    email: text("email").notNull(), // stand-in address, never a real one
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    isAnonymous: boolean("is_anonymous").notNull().default(false),
    emailEnc: text("email_enc"), // encrypted for display (AES-GCM)
    emailHash: text("email_hash"), // HMAC for lookup
    phoneEnc: text("phone_enc"), // encrypted for display
    phoneHash: text("phone_hash"), // HMAC for lookup
    language: text("language").notNull().default("en"), // en | hi | pa
    role: text("role").notNull().default("user"), // user | reviewer
    source: source(),
  },
  (t) => [
    uniqueIndex("users_email_uq").on(t.email),
    uniqueIndex("users_email_hash_uq").on(t.emailHash),
    uniqueIndex("users_phone_hash_uq").on(t.phoneHash),
  ]
);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text("ip_address"), // always null: blanked before insert
    userAgent: text("user_agent"), // always null: blanked before insert
  },
  (t) => [uniqueIndex("sessions_token_uq").on(t.token), index("sessions_user_idx").on(t.userId)]
);

/** Required by Better Auth. Unused today: there are no passwords or social providers. */
export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    providerId: text("provider_id").notNull(),
    accountId: text("account_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)]
);

/** One-time codes. `identifier` holds only the stand-in address; `value` is "<HMAC of code>:<tries used>". */
export const verifications = pgTable(
  "verifications",
  {
    id: id(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)]
);

/**
 * The journey position of a signed-in user. Written only with an active save_progress consent.
 * Allowlisted, non-identifying fields only (src/server/auth/journeyState.ts).
 */
export const journeyStates = pgTable("journey_states", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  step: integer("step").notNull(),
  answers: jsonb("answers"),
  items: jsonb("items").notNull().default(sql`'[]'::jsonb`), // product ids + qty only
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  source: source(),
});

// ---- Profile and consent ----
export const businessProfiles = pgTable(
  "business_profiles",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    segment: text("segment"),
    cityTier: text("city_tier"),
    employees: integer("employees"),
    sites: integer("sites"),
    hasGstin: boolean("has_gstin").notNull().default(false),
    gstinStatus: text("gstin_status"), // Active | Suspended | Cancelled | null (a status, not an identifier)
    gstinMasked: text("gstin_masked"), // first 2 + 9 bullets + last 4. Never the full GSTIN.
    gstinHash: text("gstin_hash"),
    createdAt: createdAt(),
    source: source(),
  },
  (t) => [uniqueIndex("business_profiles_user_uq").on(t.userId)]
);

/** Append-only consent ledger (DPDP). */
export const consents = pgTable(
  "consents",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    purpose: text("purpose", { enum: CONSENT_PURPOSES }).notNull(),
    granted: boolean("granted").notNull(),
    version: text("version").notNull(),
    createdAt: createdAt(),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
    source: source(),
  },
  (t) => [index("consents_user_purpose_idx").on(t.userId, t.purpose)]
);

// ---- Quotes and carts ----
export const savedQuotes = pgTable(
  "saved_quotes",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    quoteTokenHash: text("quote_token_hash").notNull(),
    items: jsonb("items").notNull(), // ids + qty only
    monthlyTotalPaise: bigint("monthly_total_paise", { mode: "number" }).notNull(),
    // What a recompute needs (V3b). A row without a seal cannot be reopened.
    profile: jsonb("profile"), // enums and counts only (QuoteTokenProfile)
    oneTimeSetupPaise: bigint("one_time_setup_paise", { mode: "number" }),
    contractMonths: integer("contract_months"),
    seal: text("seal"), // keyed hash over the saved fields: any later change is detected
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    status: text("status").notNull().default("ACTIVE"),
    createdAt: createdAt(),
    source: source(),
  },
  (t) => [index("saved_quotes_user_idx").on(t.userId)]
);

export const carts = pgTable(
  "carts",
  {
    id: id(),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    guestId: text("guest_id"),
    createdAt: createdAt(),
    source: source(),
  },
  (t) => [index("carts_user_idx").on(t.userId)]
);

export const cartItems = pgTable(
  "cart_items",
  {
    id: id(),
    cartId: text("cart_id").notNull().references(() => carts.id, { onDelete: "cascade" }),
    productId: text("product_id").notNull(),
    qty: integer("qty").notNull().default(1),
    savedForLater: boolean("saved_for_later").notNull().default(false),
    source: source(),
  },
  (t) => [index("cart_items_cart_idx").on(t.cartId)]
);

// ---- Orders and payments ----
export const orders = pgTable(
  "orders",
  {
    id: id(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    idempotencyKey: text("idempotency_key").notNull(), // live orders: a hash bound to the user
    requestHash: text("request_hash"), // the same key with another body is refused
    details: jsonb("details"), // orderDetailsSchema: billing, install city and area, enums and counts
    status: text("status", { enum: ORDER_STATUSES }).notNull().default("PENDING"),
    totalPaise: bigint("total_paise", { mode: "number" }).notNull(), // always from the recompute
    quoteTraceId: text("quote_trace_id"),
    cancelReason: text("cancel_reason"), // from aggregates.dropReasonsByStage for seeded cancellations
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: createdAt(),
    source: source(),
  },
  (t) => [
    uniqueIndex("orders_idempotency_key_uq").on(t.idempotencyKey),
    index("orders_user_created_idx").on(t.userId, t.createdAt),
  ]
);

export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    productId: text("product_id").notNull(),
    qty: integer("qty").notNull(),
    unitPaise: bigint("unit_paise", { mode: "number" }).notNull(),
    source: source(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)]
);

export const orderEvents = pgTable(
  "order_events",
  {
    id: id(),
    orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    status: text("status", { enum: ORDER_STATUSES }).notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    eventSource: text("event_source", { enum: ["system", "sim", "agent"] }).notNull().default("system"),
    source: source(),
  },
  (t) => [index("order_events_order_idx").on(t.orderId, t.at)]
);

export const payments = pgTable(
  "payments",
  {
    id: id(),
    orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    intentId: text("intent_id").notNull(),
    status: text("status").notNull(),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    method: text("method", { enum: PAYMENT_METHODS }).notNull(),
    createdAt: createdAt(),
    source: source(),
  },
  (t) => [index("payments_order_idx").on(t.orderId)]
);

export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: id(),
    providerEventId: text("provider_event_id").notNull(),
    body: jsonb("body").notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("webhook_events_provider_event_id_uq").on(t.providerEventId)]
);

// ---- Notifications ----
export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    link: text("link"),
    vars: jsonb("vars"), // template values: the text is rendered in the reader's language
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
    source: source(),
  },
  (t) => [index("notifications_user_read_idx").on(t.userId, t.readAt)]
);

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    keys: jsonb("keys").notNull(),
    createdAt: createdAt(),
    source: source(),
  },
  (t) => [uniqueIndex("push_subscriptions_endpoint_uq").on(t.endpoint)]
);

// ---- KYC, handoffs ----
export const kycCases = pgTable(
  "kyc_cases",
  {
    id: id(),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    status: text("status", { enum: KYC_STATUSES }).notNull(),
    ruleCodes: text("rule_codes").array().notNull().default(sql`'{}'::text[]`),
    extractionRef: text("extraction_ref"), // Mongo id
    reviewerNote: text("reviewer_note"),
    createdAt: createdAt(),
    source: source(),
  },
  (t) => [index("kyc_cases_status_idx").on(t.status)]
);

export const handoffs = pgTable(
  "handoffs",
  {
    id: id(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    reasonCode: text("reason_code").notNull(),
    brief: text("brief").notNull(), // AI-drafted, PII-free
    status: text("status").notNull().default("OPEN"),
    createdAt: createdAt(),
    source: source(),
  },
  (t) => [index("handoffs_status_idx").on(t.status)]
);

// ---- Outbox, analytics, audit ----
export const outbox = pgTable(
  "outbox",
  {
    id: id(),
    topic: text("topic").notNull(),
    payload: jsonb("payload").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    claimedAt: timestamp("claimed_at", { withTimezone: true }), // a relay's lease on the row
    attempts: integer("attempts").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("outbox_unpublished_idx").on(t.publishedAt)]
);

export const events = pgTable(
  "events",
  {
    id: id(),
    anonId: text("anon_id").notNull(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    props: jsonb("props").notNull().default(sql`'{}'::jsonb`), // no PII
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    source: source(),
  },
  (t) => [index("events_at_idx").on(t.at)]
);

export const dailyFunnelStats = pgTable(
  "daily_funnel_stats",
  {
    id: id(),
    day: text("day").notNull(), // YYYY-MM-DD
    stage: text("stage").notNull(),
    count: integer("count").notNull(),
    segment: text("segment").notNull().default("all"),
    source: source(),
  },
  (t) => [uniqueIndex("daily_funnel_stats_uq").on(t.day, t.stage, t.segment)]
);

/** Hash-chained, tamper-evident. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    target: text("target"),
    prevHash: text("prev_hash").notNull(),
    hash: text("hash").notNull(),
    source: source(),
  },
  // One row per predecessor: two writers cannot fork the chain.
  (t) => [uniqueIndex("audit_log_hash_uq").on(t.hash), uniqueIndex("audit_log_prev_hash_uq").on(t.prevHash), index("audit_log_at_idx").on(t.at)]
);
