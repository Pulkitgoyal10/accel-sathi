"use client";

/**
 * First-party funnel tracker. No third-party script. Nothing is queued or sent unless this visitor
 * accepted analytics, and the server drops anything without that consent in its ledger.
 */
import { ensureGuestSession } from "./accountClient";
import { ANALYTICS_ASKED_COOKIE } from "./analyticsCookie";
import { allowedProps, MAX_BATCH, type FunnelEvent, type FunnelProps } from "./funnel";

const CHOICE_KEY = "accel_analytics";
const SENT_KEY = "accel_analytics_sent";
const FLUSH_MS = 1500;

export type AnalyticsChoice = "granted" | "denied" | null;

export function analyticsChoice(): AnalyticsChoice {
  try {
    const v = localStorage.getItem(CHOICE_KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return "denied"; // no storage: never ask, never track
  }
}

/** Tells the server only that the question was answered, not what the answer was. */
export function rememberAsked(): void {
  document.cookie = `${ANALYTICS_ASKED_COOKIE}=1; path=/; max-age=31536000; samesite=lax`;
}

const queue: { name: FunnelEvent; props: FunnelProps }[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let listening = false;

export function flushEvents(beacon = false): void {
  if (timer) clearTimeout(timer);
  timer = undefined;
  if (queue.length === 0) return;
  const body = JSON.stringify({ events: queue.splice(0, MAX_BATCH) });
  if (beacon && navigator.sendBeacon?.("/api/events", new Blob([body], { type: "application/json" }))) return;
  void fetch("/api/events", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => undefined);
}

/** Counts each funnel step once per tab. */
export function track(name: FunnelEvent, props: Record<string, unknown> = {}): void {
  if (typeof window === "undefined" || analyticsChoice() !== "granted") return;
  try {
    const sent: string[] = JSON.parse(sessionStorage.getItem(SENT_KEY) ?? "[]");
    if (sent.includes(name)) return;
    sessionStorage.setItem(SENT_KEY, JSON.stringify([...sent, name]));
  } catch {
    return;
  }
  queue.push({ name, props: allowedProps(props) });
  if (!listening) {
    listening = true;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flushEvents(true);
    });
  }
  timer ??= setTimeout(() => flushEvents(), FLUSH_MS);
}

/** "Allow" needs a ledger row first, so a guest gets an anonymous account (no personal data). */
export async function chooseAnalytics(granted: boolean): Promise<boolean> {
  try {
    if (granted) {
      await ensureGuestSession();
      const res = await fetch("/api/events/consent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ granted }) });
      if (!res.ok) return false;
    }
    localStorage.setItem(CHOICE_KEY, granted ? "granted" : "denied");
    rememberAsked();
    return true;
  } catch {
    return false;
  }
}
