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
    // The five account moments (blueprint §6). The app shows these; the pure rules in src/domain/nudges.ts decide.
    r("save_after_quote", "quote_shown", "in_app", "account_saved", 7 * DAY, false, { signedIn: false }),
    r("save_custom_bundle", "quote_engaged", "in_app", "account_saved", 7 * DAY, false, { signedIn: false, minAddonChanges: 2, minSecondsOnQuote: 180 }),
    r("save_kyc_progress", "kyc_started", "in_app", "account_saved", 7 * DAY, false, { signedIn: false }),
    r("checkout_sign_in", "checkout_started", "in_app", "account_saved", 0, false, { signedIn: false, required: true }),
    r("return_quote_waiting", "return_visit", "in_app", "quote_saved", DAY, true, { signedIn: true, hasSavedQuote: true }),
    r("quote_expiring", "quote_expiring", "email", "quote_expiring", 3 * DAY, true, { hoursLeft: 48 }),
    r("payment_failed_retry", "payment_failed", "in_app", "payment_failed", DAY, false),
    r("kyc_fix_reminder", "kyc_needs_review", "email", "kyc_needs_review", 2 * DAY, true),
    r("install_slot", "order_confirmed", "push", "install_booked", 2 * DAY, true),
    r("abandoned_cart", "cart_idle", "email", "quote_saved", 3 * DAY, true, { idleHours: 24 }),
  ];
}
