"use client";

import React, { useState } from "react";
import { useLocale } from "@/context/LocaleContext";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { PhoneCall, X, Clock, CheckCircle2 } from "lucide-react";

interface HandoffModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang?: "en" | "hi" | "pa";
}

export function HandoffModal({ isOpen, onClose, lang = "en" }: HandoffModalProps) {
  const { t } = useLocale();
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  if (!isOpen) return null;

  async function handleRequestCallback() {
    setLoading(true);
    try {
      await fetch("/api/handoff", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          reason: reason || "Customer requested human advisor assistance",
          lang,
        }),
      });

      // Save to sessionStorage for /console hand-off queue visibility
      if (typeof window !== "undefined") {
        try {
          const existing = JSON.parse(sessionStorage.getItem("accel_sathi_callbacks") || "[]");
          const newCb = {
            id: `CB-${Math.floor(1000 + Math.random() * 9000)}`,
            timestamp: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
            reason: reason || "Customer requested human advisor assistance",
            lang: lang.toUpperCase(),
            channel: "Step 2 Advisor",
            status: "Pending",
            slaMinutes: 120,
          };
          sessionStorage.setItem("accel_sathi_callbacks", JSON.stringify([newCb, ...existing]));
        } catch {}
      }

      setSubmitted(true);
    } catch {
      setSubmitted(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="handoff-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
    >
      <div className="bg-white rounded-[var(--radius-card)] border border-[var(--color-border)] shadow-xl max-w-md w-full p-6 relative">
        <button
          onClick={onClose}
          aria-label={t("common.cancel")}
          className="absolute top-4 right-4 text-[var(--color-muted)] hover:text-[var(--color-ink)] p-1 rounded-full focus:outline-none focus:ring-2 focus:ring-[var(--color-brand)]"
        >
          <X className="w-5 h-5" />
        </button>

        {!submitted ? (
          <div>
            <div className="flex items-center gap-2 mb-2">
              <PhoneCall className="w-5 h-5 text-[var(--color-brand)]" />
              <h3 id="handoff-title" className="text-lg font-bold text-[var(--color-ink)]">
                {t("handoff.title")}
              </h3>
              <Pill variant="simulated">{t("common.simulatedTag")}</Pill>
            </div>

            <p className="text-sm text-[var(--color-muted)] mb-4 leading-relaxed">
              {t("handoff.subtitle")}
            </p>

            <div className="bg-[var(--color-background)] rounded-xl p-3 border border-[var(--color-border)] mb-4 flex items-center gap-2 text-xs text-[var(--color-ink)]">
              <Clock className="w-4 h-4 text-[var(--color-brand)] flex-shrink-0" />
              <span>{t("handoff.phoneLabel")}</span>
            </div>

            <label htmlFor="handoff-reason" className="block text-xs font-medium text-[var(--color-muted)] mb-1">
              {t("handoff.reasonPrompt")}
            </label>
            <textarea
              id="handoff-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. 'I want to ask about custom multi-branch setup...'"
              rows={3}
              className="w-full text-sm rounded-xl border border-[var(--color-border)] p-3 mb-5 focus:outline-none focus:border-[var(--color-brand)] focus:ring-1 focus:ring-[var(--color-brand)]"
            />

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={onClose}
              >
                {t("common.cancel")}
              </Button>
              <Button
                variant="primary"
                className="flex-1"
                loading={loading}
                onClick={handleRequestCallback}
              >
                {t("handoff.requestCallback")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="text-center py-4">
            <CheckCircle2 className="w-12 h-12 text-[var(--color-success)] mx-auto mb-3" />
            <h4 className="text-base font-bold text-[var(--color-ink)] mb-2">
              {t("handoff.callbackSuccess")}
            </h4>
            <p className="text-xs text-[var(--color-muted)] mb-5">
              Simulated demonstration: No personal phone numbers or callback jobs are stored on our servers.
            </p>
            <Button variant="primary" className="w-full" onClick={onClose}>
              {t("common.next")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
