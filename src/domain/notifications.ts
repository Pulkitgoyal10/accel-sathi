/** Pure notification rules and rendering. Same template, locale and values give the same text. */
export type NotificationLocale = "en" | "hi" | "pa";

/** Every kind the app writes. Each has a template in all three languages. */
export const NOTIFICATION_KINDS = [
  "quote_saved",
  "quote_expiring",
  "order_placed",
  "payment_received",
  "payment_failed",
  "order_cancelled",
  "kyc_needs_review",
  "kyc_failed",
  "kyc_passed",
  "docs_verified",
  "install_booked",
  "line_live",
  "offer_yearly",
  "handoff_closed",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export type NotificationConsent = "notifications" | "marketing";

/**
 * The consent without which a notification is not even written. Messages about the visitor's own
 * order or saved quote are part of that service; KYC and offers need their own consent.
 */
export function consentToStore(kind: NotificationKind): NotificationConsent | null {
  if (kind.startsWith("offer_")) return "marketing";
  if (kind.startsWith("kyc_")) return "notifications";
  return null;
}

/** Order confirmation, payment failed, KYC needs attention. Email always also needs the notifications consent. */
export const EMAIL_KINDS: readonly NotificationKind[] = ["payment_received", "payment_failed", "kyc_needs_review", "kyc_failed"];

export interface NotificationTemplate {
  id: string;
  texts: Record<NotificationLocale, { title: string; body: string }>;
  variables: string[];
}

/** Values that are dates (YYYY-MM-DD) are written the way the reader's language writes them. */
function format(value: string, locale: NotificationLocale): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Intl.DateTimeFormat(`${locale}-IN`, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}

/**
 * A value may come per language (`reason_hi`) or once (`reason`). Null when a value the template
 * needs is missing: a half-filled message is never shown.
 */
export function renderNotification(template: NotificationTemplate, locale: NotificationLocale, vars: Record<string, string>) {
  const value = (name: string) => vars[`${name}_${locale}`] || vars[name] || vars[`${name}_en`];
  if (template.variables.some((v) => !value(v))) return null;
  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (all, name: string) => (value(name) ? format(value(name), locale) : all));
  const text = template.texts[locale];
  return { title: fill(text.title), body: fill(text.body) };
}
