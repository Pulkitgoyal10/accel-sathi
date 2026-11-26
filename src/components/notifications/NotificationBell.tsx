"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { useLocale } from "@/context/LocaleContext";
import { cn } from "@/lib/utils";
import { useInbox } from "./useInbox";

export function NotificationBell({ className, current }: { className: string; current: boolean }) {
  const { t } = useLocale();
  const unread = useInbox().query.data?.unread ?? 0;
  const label = unread > 0 ? t("notify.bellCount", { n: unread }) : t("header.notifications");
  return (
    <Link href="/account/notifications" className={cn(className, "relative")} aria-label={label} title={label} aria-current={current ? "page" : undefined} data-testid="header-bell">
      <Bell className="h-5 w-5" aria-hidden="true" />
      {unread > 0 && (
        <Badge variant="count" className="absolute right-0 top-0.5" data-testid="header-bell-count" aria-hidden="true">
          {unread > 99 ? "99+" : unread}
        </Badge>
      )}
    </Link>
  );
}
