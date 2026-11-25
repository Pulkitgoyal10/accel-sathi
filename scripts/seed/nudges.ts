/** 10 nudge rules as data: the 5 account-save moments plus 5 reminders. Consent is required where a message leaves the app. */
export function buildNudges() {
  const DAY = 86_400;
  const r = (id: string, event: string, channel: "in_app" | "push" | "email" | "whatsapp", templateId: string, cooldown: number, requiresConsent: boolean, state?: Record<string, unknown>) => ({
    id,
    trigger: { event, ...(state ? { state } : {}) },
    channel,
    templateId,
    cooldown,
    requiresConsent,
    source: "seed" as const,
  });
  return [
    r("save_after_quote", "quote_created", "in_app", "account_saved", 7 * DAY, false),
    r("save_after_kyc", "kyc_passed", "in_app", "account_saved", 7 * DAY, false),
    r("save_after_order", "order_created", "in_app", "account_saved", 7 * DAY, false),
    r("save_before_payment", "payment_started", "in_app", "account_saved", 7 * DAY, false),
    r("save_on_return", "return_visit", "in_app", "account_saved", 14 * DAY, false),
    r("quote_expiring", "quote_expiring", "email", "quote_expiring", 3 * DAY, true, { hoursLeft: 48 }),
    r("payment_failed_retry", "payment_failed", "in_app", "payment_failed", DAY, false),
    r("kyc_fix_reminder", "kyc_needs_review", "email", "kyc_needs_review", 2 * DAY, true),
    r("install_slot", "order_confirmed", "push", "install_booked", 2 * DAY, true),
    r("abandoned_cart", "cart_idle", "email", "quote_saved", 3 * DAY, true, { idleHours: 24 }),
  ];
}
