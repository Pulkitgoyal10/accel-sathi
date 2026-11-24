"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Radio } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { useLocale } from "@/context/LocaleContext";
import type { TranslationKey } from "@/lib/i18n";

export interface LiveEvent {
  segment: "micro" | "prof" | "multi" | "mfg";
  productIds: string[];
  ts: string;
}

interface FeedResponse {
  ok: boolean;
  events: LiveEvent[];
  productNames: Record<string, string>;
  source: "redis" | "memory";
}

export const POLL_MS = 5000;
const MAX_BACKOFF_MS = 30000;

/** 5 s normally; doubles per consecutive failure up to 30 s. */
export function nextPollDelay(failures: number): number {
  if (failures <= 0) return POLL_MS;
  return Math.min(POLL_MS * 2 ** failures, MAX_BACKOFF_MS);
}

const eventKey = (e: LiveEvent) => `${e.ts}|${e.segment}|${e.productIds.join(",")}`;

const SEGMENT_KEYS: Record<LiveEvent["segment"], TranslationKey> = {
  micro: "receipt.segment_micro",
  prof: "receipt.segment_prof",
  multi: "receipt.segment_multi",
  mfg: "receipt.segment_mfg",
};

export function LiveNowPanel() {
  const { t } = useLocale();
  const [events, setEvents] = useState<LiveEvent[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [source, setSource] = useState<"redis" | "memory" | null>(null);
  const [paused, setPaused] = useState(false);
  const [fresh, setFresh] = useState<Set<string>>(new Set());

  const seen = useRef<Set<string> | null>(null);
  const failures = useRef(0);
  const retryAfterMs = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopped = useRef(false);

  const poll = useCallback(async () => {
    if (stopped.current) return;
    let delay = POLL_MS;
    try {
      const res = await fetch("/api/console/feed", { cache: "no-store" });
      if (res.status === 429) {
        const body = (await res.json().catch(() => ({}))) as { retryAfterSeconds?: number };
        retryAfterMs.current = Math.max(POLL_MS, (body.retryAfterSeconds ?? 5) * 1000);
        throw new Error("rate-limited");
      }
      if (!res.ok) throw new Error("bad-status");
      const data = (await res.json()) as FeedResponse;
      if (!data.ok || !Array.isArray(data.events)) throw new Error("bad-shape");

      failures.current = 0;
      retryAfterMs.current = 0;
      setPaused(false);
      setNames(data.productNames ?? {});
      setSource(data.source);
      setEvents(data.events);

      const keys = data.events.map(eventKey);
      if (seen.current === null) {
        seen.current = new Set(keys); // first load: nothing is "new"
      } else {
        const added = keys.filter((k) => !seen.current!.has(k));
        keys.forEach((k) => seen.current!.add(k));
        if (added.length > 0) {
          setFresh(new Set(added));
          setTimeout(() => setFresh(new Set()), 3500);
        }
      }
    } catch {
      failures.current += 1;
      setPaused(true);
      delay = Math.max(nextPollDelay(failures.current), retryAfterMs.current);
    }
    if (!stopped.current && !document.hidden) {
      timer.current = setTimeout(poll, delay);
    }
  }, []);

  useEffect(() => {
    stopped.current = false;
    void poll();
    function onVisibility() {
      if (timer.current) clearTimeout(timer.current);
      if (!document.hidden) void poll();
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped.current = true;
      if (timer.current) clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [poll]);

  return (
    <Card className="p-4 sm:p-5 space-y-3" data-testid="live-now">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[var(--color-ink)] flex items-center gap-2">
          <Radio className="w-4 h-4 text-[var(--color-brand)]" aria-hidden="true" />
          {t("liveFeed.title")}
        </h2>
        <Pill variant="simulated">{t("liveFeed.pill")}</Pill>
      </div>
      <p className="text-xs text-[var(--color-muted)]">{t("liveFeed.label")}</p>

      {paused && (
        <p role="status" className="text-xs text-[var(--color-warning)]" data-testid="live-paused">
          {t("liveFeed.paused")}
        </p>
      )}

      {events === null ? (
        !paused && <p className="text-xs text-[var(--color-muted)]">{t("liveFeed.loading")}</p>
      ) : events.length === 0 ? (
        <p className="text-sm text-[var(--color-muted)]" data-testid="live-empty">
          {t("liveFeed.empty")}
        </p>
      ) : (
        <ul className="divide-y divide-[var(--color-border)]" aria-live="polite">
          {events.map((e) => {
            const k = eventKey(e);
            return (
              <li
                key={k}
                className={`py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs transition-colors motion-reduce:transition-none ${
                  fresh.has(k) ? "bg-[var(--color-brand-tint)]" : ""
                }`}
              >
                <span className="font-semibold text-[var(--color-ink)]">
                  {t(SEGMENT_KEYS[e.segment])}
                </span>
                <span className="text-[var(--color-muted)] sm:flex-1 sm:px-3">
                  {e.productIds.map((id) => names[id] ?? id).join(" · ")}
                </span>
                <time dateTime={e.ts} className="font-mono text-[var(--color-muted)]">
                  {new Date(e.ts).toLocaleTimeString("en-IN")}
                </time>
              </li>
            );
          })}
        </ul>
      )}

      {source === "memory" && (
        <p className="text-[11px] text-[var(--color-muted)]">{t("liveFeed.memoryNote")}</p>
      )}
    </Card>
  );
}
