"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useLocale } from "@/context/LocaleContext";
import { verifyPath } from "@/lib/verifyClient";

/**
 * S3 "Verify this price" (R5): a link and a QR code to /verify#t=<quoteToken>. The QR is a
 * data: URL PNG made in the browser by the qrcode package (no network call; CSP img-src
 * allows data:). Opens in a new tab so the journey state in this tab is kept.
 */
export function VerifyPriceLink({ quoteToken }: { quoteToken: string }) {
  const { t } = useLocale();
  const href = verifyPath(quoteToken);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setQr(null);
    const absolute = `${window.location.origin}${href}`;
    import("qrcode")
      .then((mod) => (mod.default ?? mod).toDataURL(absolute, { errorCorrectionLevel: "L", margin: 1, width: 192 }))
      .then((url) => {
        if (!cancelled) setQr(url);
      })
      .catch(() => {
        // The QR is optional; the link below always works.
      });
    return () => {
      cancelled = true;
    };
  }, [href]);

  return (
    <div className="mt-3 flex items-center gap-3" data-testid="verify-price">
      {qr && (
        // eslint-disable-next-line @next/next/no-img-element -- a data: URL made in the browser; next/image adds nothing
        <img
          src={qr}
          alt={t("receipt.verifyQrAlt")}
          width={72}
          height={72}
          className="w-[72px] h-[72px] shrink-0 rounded-md border border-[var(--color-border)] bg-white"
          data-testid="verify-qr"
        />
      )}
      <div className="min-w-0">
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="verify-link"
          className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-semibold text-[var(--color-brand)] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-brand)] rounded"
        >
          <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden />
          {t("receipt.verifyLink")}
        </a>
        <p className="text-[11px] text-[var(--color-muted)] leading-snug">{t("receipt.verifyNote")}</p>
      </div>
    </div>
  );
}
