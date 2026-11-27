"use client";

import React, { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { useLocale } from "@/context/LocaleContext";
import { auditStatusSchema, type AuditStatus } from "@/lib/reviewContract";

/** Live check of the hash-chained audit log. */
export function AuditChainCard() {
  const { t, locale } = useLocale();
  const [status, setStatus] = useState<AuditStatus | "loading" | "error">("loading");

  useEffect(() => {
    let live = true;
    fetch("/api/audit/status", { cache: "no-store" })
      .then(async (res) => auditStatusSchema.parse(await res.json()))
      .then((data) => live && setStatus(data))
      .catch(() => live && setStatus("error"));
    return () => {
      live = false;
    };
  }, []);

  return (
    <Card className="p-6 space-y-2 scroll-mt-20" id="audit-chain" data-testid="audit-chain">
      <h2 className="text-lg font-bold text-[var(--color-ink)]">{t("review.chainTitle")}</h2>
      <p role="status" className={`text-sm font-semibold ${typeof status === "object" && !status.intact ? "text-[#C62828]" : "text-[var(--color-ink)]"}`}>
        {status === "loading"
          ? t("review.chainChecking")
          : status === "error"
            ? t("review.chainUnavailable")
            : t(status.intact ? "review.chainIntact" : "review.chainBroken", {
                n: status.entries.toLocaleString("en-IN"),
                time: new Date(status.checkedAt).toLocaleTimeString(`${locale}-IN`, { hour: "2-digit", minute: "2-digit" }),
              })}
      </p>
      <p className="text-xs leading-relaxed text-[var(--color-muted)]">{t("review.chainHow")}</p>
    </Card>
  );
}
