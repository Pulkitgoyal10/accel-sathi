/** Pure notification rendering. Same template, locale and values give the same text. */
export type NotificationLocale = "en" | "hi" | "pa";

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

/** Null when a value the template needs is missing: a half-filled message is never shown. */
export function renderNotification(template: NotificationTemplate, locale: NotificationLocale, vars: Record<string, string>) {
  if (template.variables.some((v) => !vars[v])) return null;
  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (all, name: string) => (vars[name] ? format(vars[name], locale) : all));
  const text = template.texts[locale];
  return { title: fill(text.title), body: fill(text.body) };
}
