"use client";

/**
 * Offered only after a first order or a saved quote. The card opens a sheet that says what will be
 * sent and why; the browser's own permission prompt appears only when "Allow" is tapped there.
 */
import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Sheet, SheetContent } from "@/components/ui/Sheet";
import { useLocale } from "@/context/LocaleContext";
import { enablePush, fetchPushStatus, pushSupported, type EnableOutcome } from "@/lib/pushClient";

const DISMISSED_KEY = "accel_push_prompt_dismissed";

export function PushPrompt() {
  const { t } = useLocale();
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<EnableOutcome | null>(null);

  useEffect(() => {
    // Already answered (either way), or put off on this device: never asked again.
    if (!pushSupported() || Notification.permission !== "default" || localStorage.getItem(DISMISSED_KEY)) return;
    let alive = true;
    void fetchPushStatus().then((s) => {
      if (alive && s?.signedIn) setPublicKey(s.publicKey);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!publicKey) return null;

  function notNow() {
    localStorage.setItem(DISMISSED_KEY, "1");
    setOpen(false);
    setPublicKey(null);
  }

  async function allow() {
    setBusy(true);
    const result = await enablePush(publicKey as string);
    setBusy(false);
    setOutcome(result);
    setOpen(false);
  }

  return (
    <Card className="space-y-2" data-testid="push-prompt">
      {outcome ? (
        <p role="status" className="text-sm font-semibold">
          {t(outcome === "on" ? "notify.pushOn" : outcome === "denied" ? "notify.pushDenied" : "notify.pushFailed")}
        </p>
      ) : (
        <>
          <p className="flex items-start gap-2 text-sm font-semibold">
            <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-brand)]" aria-hidden="true" />
            {t("notify.pushCard")}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="min-h-[44px] text-sm" onClick={() => setOpen(true)}>
              {t("notify.pushStart")}
            </Button>
            <Button type="button" variant="outline" className="min-h-[44px] text-sm" onClick={notNow}>
              {t("notify.pushLater")}
            </Button>
          </div>
        </>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" title={t("notify.sheetTitle")} closeLabel={t("notify.close")} data-testid="push-sheet">
          <p className="text-sm">{t("notify.sheetWhy")}</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--color-muted)]">
            <li>{t("notify.sheetOrders")}</li>
            <li>{t("notify.sheetAttention")}</li>
            <li>{t("notify.sheetNoAds")}</li>
          </ul>
          <p className="text-xs text-[var(--color-muted)]">{t("notify.sheetConsent")}</p>
          <Button type="button" size="lg" className="w-full text-base" loading={busy} disabled={busy} onClick={() => void allow()}>
            {t("notify.sheetAllow")}
          </Button>
          <Button type="button" variant="outline" className="min-h-[44px] w-full text-sm" onClick={notNow}>
            {t("notify.pushLater")}
          </Button>
        </SheetContent>
      </Sheet>
    </Card>
  );
}
