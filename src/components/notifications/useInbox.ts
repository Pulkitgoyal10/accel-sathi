"use client";

import { useCallback, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "@/context/LocaleContext";
import { ACCOUNT_EVENT } from "@/lib/accountClient";
import { JOBS_RAN_EVENT } from "@/lib/jobsEvent";
import { inboxSchema, type Inbox } from "@/lib/notificationContract";

export const INBOX_KEY = "notifications";
export const INBOX_POLL_MS = 20_000;

async function fetchInbox(locale: string): Promise<Inbox> {
  const res = await fetch(`/api/account/notifications?locale=${locale}`, { cache: "no-store" });
  return inboxSchema.parse(await res.json());
}

/** The bell and the inbox page share this. It polls every 20 s, and not while the tab is hidden. */
export function useInbox() {
  const { locale } = useLocale();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: [INBOX_KEY, locale],
    queryFn: () => fetchInbox(locale),
    // A guest has nothing to poll for; signing in reloads through the account event.
    refetchInterval: (q) => (q.state.data?.signedIn ? INBOX_POLL_MS : false),
    refetchIntervalInBackground: false,
    retry: 1,
  });

  const reload = useCallback(() => void client.invalidateQueries({ queryKey: [INBOX_KEY] }), [client]);

  useEffect(() => {
    window.addEventListener(ACCOUNT_EVENT, reload);
    window.addEventListener(JOBS_RAN_EVENT, reload);
    return () => {
      window.removeEventListener(ACCOUNT_EVENT, reload);
      window.removeEventListener(JOBS_RAN_EVENT, reload);
    };
  }, [reload]);

  const markRead = useCallback(
    async (id: string | null) => {
      const res = await fetch("/api/account/notifications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(id ? { op: "read", id } : { op: "readAll" }),
        // Finishes even when the tap also opens another page.
        keepalive: true,
      }).catch(() => null);
      reload();
      return !!res?.ok;
    },
    [reload]
  );

  return { query, markRead };
}
