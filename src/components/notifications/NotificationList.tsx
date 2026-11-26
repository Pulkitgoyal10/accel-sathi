"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pill } from "@/components/ui/Pill";
import { Skeleton } from "@/components/ui/Skeleton";
import { useLocale } from "@/context/LocaleContext";
import type { Inbox } from "@/lib/notificationContract";
import { cn } from "@/lib/utils";
import { useInbox } from "./useInbox";

type Item = Inbox["items"][number];

const IST = "Asia/Kolkata";
const dayKey = (at: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: IST }).format(at);

/** Newest first, one group per calendar day in India. */
function byDay(items: Item[]) {
  const groups: { day: string; items: Item[] }[] = [];
  for (const item of items) {
    const day = dayKey(new Date(item.createdAt));
    const last = groups[groups.length - 1];
    if (last?.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}

export function NotificationList() {
  const { t, locale } = useLocale();
  const { query, markRead } = useInbox();
  const data = query.data;

  const today = dayKey(new Date());
  const yesterday = dayKey(new Date(Date.now() - 86_400_000));
  const dayLabel = (day: string) =>
    day === today
      ? t("notify.today")
      : day === yesterday
        ? t("notify.yesterday")
        : new Intl.DateTimeFormat(`${locale}-IN`, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
  const time = new Intl.DateTimeFormat(`${locale}-IN`, { hour: "numeric", minute: "2-digit", timeZone: IST });

  return (
    <div className="container max-w-2xl space-y-4 py-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold">{t("header.notifications")}</h1>
        {!!data?.unread && (
          <Button type="button" variant="outline" className="min-h-[44px] text-sm" onClick={() => void markRead(null)}>
            {t("notify.markAll")}
          </Button>
        )}
      </div>

      {query.isPending && (
        <div aria-busy="true" className="space-y-3">
          <span role="status" className="sr-only">
            {t("account.loading")}
          </span>
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      )}
      {query.isError && !data && <ErrorState title={t("notify.error")} retryLabel={t("general.try_again")} onRetry={() => void query.refetch()} />}
      {data && !data.signedIn && (
        <Card className="space-y-3 text-center" data-testid="notifications-signed-out">
          <p className="text-sm">{t("notify.signIn")}</p>
          <Button asChild variant="outline" className="min-h-[44px] text-sm">
            <Link href="/account">{t("tabbar.account")}</Link>
          </Button>
        </Card>
      )}
      {data?.signedIn && data.items.length === 0 && <EmptyState title={t("notify.empty")} />}

      {data?.signedIn && data.items.some((n) => n.demo) && <Pill variant="simulated">{t("products.demoData")}</Pill>}
      {data?.signedIn &&
        byDay(data.items).map((group) => (
          <section key={group.day} className="space-y-2">
            <h2 className="text-sm font-bold text-[var(--color-muted)]">{dayLabel(group.day)}</h2>
            <ul className="space-y-2">
              {group.items.map((n) => {
                const content = (
                  <>
                    <span className="flex items-start justify-between gap-3">
                      <span className="flex items-start gap-2">
                        {!n.read && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--color-brand)]" aria-hidden="true" />}
                        <span className={cn("text-sm", n.read ? "font-semibold" : "font-extrabold")}>
                          {!n.read && <span className="sr-only">{t("notify.unread")} </span>}
                          {n.title}
                        </span>
                      </span>
                      <time className="shrink-0 text-xs text-[var(--color-muted)]" dateTime={n.createdAt}>
                        {time.format(new Date(n.createdAt))}
                      </time>
                    </span>
                    <span className="mt-1 block break-words text-sm text-[var(--color-muted)]">{n.body}</span>
                  </>
                );
                const box = "block w-full min-h-[44px] rounded-[var(--radius-card)] border border-[var(--color-border)] p-3 text-left";
                const tone = n.read ? "bg-white" : "bg-[var(--color-brand-tint)]";
                return (
                  <li key={n.id} data-testid="notification" data-read={n.read}>
                    {n.link ? (
                      <Link href={n.link} className={cn(box, tone)} onClick={() => !n.read && void markRead(n.id)}>
                        {content}
                      </Link>
                    ) : (
                      <button type="button" className={cn(box, tone)} onClick={() => !n.read && void markRead(n.id)}>
                        {content}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
    </div>
  );
}
