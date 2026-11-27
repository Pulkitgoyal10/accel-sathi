"use client";

import React, { useState } from "react";
import { Camera, FileText, ScanText, Upload } from "lucide-react";
import { useLocale } from "@/context/LocaleContext";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { DOC_TYPES, MIN_CONFIDENCE, type DocType } from "@/domain/kycExtraction";
import { MAX_DOC_BYTES, extractResponseSchema, type ExtractResponse } from "@/lib/kycExtractContract";

const STATUS_PILL = { PASSED: "valid", NEEDS_REVIEW: "human_review", FAILED: "failed" } as const;
const DOC_LABEL: Record<DocType, string> = {
  gst_certificate: "docReader.doc_gst",
  udyam_certificate: "docReader.doc_udyam",
  address_proof: "docReader.doc_address",
  signatory_id: "docReader.doc_signatory",
};

type State = { kind: "idle" } | { kind: "loading" } | { kind: "error"; key: string } | { kind: "done"; result: ExtractResponse };

/** Read one document (a sample or an upload). The result comes from the rules, not from the reader. */
export function DocReader({ sampleId, consentToken }: { sampleId: string; consentToken: string }) {
  const { locale, t } = useLocale();
  const [docType, setDocType] = useState<DocType>("gst_certificate");
  const [state, setState] = useState<State>({ kind: "idle" });

  // A result belongs to the sample and document it was read from.
  const [shownFor, setShownFor] = useState(sampleId);
  if (shownFor !== sampleId) {
    setShownFor(sampleId);
    setState({ kind: "idle" });
  }

  async function read(file?: File) {
    if (file && file.size > MAX_DOC_BYTES) return setState({ kind: "error", key: "docReader.tooBig" });
    setState({ kind: "loading" });
    const form = new FormData();
    form.set("consentToken", consentToken);
    form.set("docType", docType);
    if (file) form.set("file", file);
    else form.set("sampleId", sampleId);
    try {
      const res = await fetch("/api/kyc/extract", { method: "POST", body: form });
      const parsed = extractResponseSchema.safeParse(await res.json());
      if (res.ok && parsed.success) return setState({ kind: "done", result: parsed.data });
      const key =
        res.status === 429 ? "docReader.busy" : res.status === 415 ? "docReader.badType" : res.status === 413 ? "docReader.tooBig" : res.status === 404 ? "docReader.noSample" : res.status === 403 ? "docReader.noConsent" : "docReader.failed";
      setState({ kind: "error", key });
    } catch {
      setState({ kind: "error", key: "docReader.failed" });
    }
  }

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // so the same file can be picked again
    if (file) void read(file);
  };
  const busy = state.kind === "loading";
  const fileLabel =
    "flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border border-[#E3E6EC] bg-white text-xs font-semibold text-[#0F1A2E] cursor-pointer focus-within:ring-2 focus-within:ring-[#E4002B]";

  return (
    <section data-testid="doc-reader" className="bg-white rounded-2xl border border-[#E3E6EC] p-4 shadow-sm space-y-3">
      <h3 className="text-sm font-bold text-[#0F1A2E] flex items-center gap-2">
        <ScanText className="w-4 h-4 text-[#E4002B]" />
        {t("docReader.title")}
      </h3>
      <p role="note" className="rounded-xl bg-[#FFF7E6] border border-[#B7791F]/40 p-2.5 text-xs font-semibold text-[#7A4F0E]">
        {t("docReader.banner")}
      </p>

      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("docReader.pickDoc")}>
        {DOC_TYPES.map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={docType === d}
            data-testid={`doc-type-${d}`}
            onClick={() => {
              setDocType(d);
              setState({ kind: "idle" });
            }}
            className={`min-h-[44px] rounded-xl border px-2 py-1.5 text-xs font-semibold ${
              docType === d ? "bg-[#0F1A2E] text-white border-[#0F1A2E]" : "bg-[#F4F5F8] text-[#0F1A2E] border-[#E3E6EC]"
            }`}
          >
            {t(DOC_LABEL[d])}
          </button>
        ))}
      </div>

      <Button type="button" variant="primary" className="w-full min-h-[44px] text-sm" disabled={busy} data-testid="doc-use-sample" onClick={() => void read()}>
        <FileText className="w-4 h-4 mr-1.5" />
        {t("docReader.useSample", { id: sampleId })}
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <label className={fileLabel}>
          <Upload className="w-4 h-4" />
          {t("docReader.upload")}
          <input type="file" className="sr-only" data-testid="doc-upload" disabled={busy} accept="image/png,image/jpeg,image/webp,application/pdf" onChange={pick} />
        </label>
        <label className={fileLabel}>
          <Camera className="w-4 h-4" />
          {t("docReader.camera")}
          {/* The phone's own camera app takes the photo, so the site never asks for camera access. */}
          <input type="file" className="sr-only" disabled={busy} accept="image/jpeg,image/png" capture="environment" onChange={pick} />
        </label>
      </div>
      <p className="text-[11px] text-[#5B6475]">{t("docReader.privacy")}</p>

      <div aria-live="polite" className="space-y-3">
        {busy && (
          <p className="flex items-center gap-2 text-xs font-semibold text-[#0F1A2E]">
            <span className="w-4 h-4 border-2 border-[#E4002B] border-t-transparent rounded-full animate-spin motion-reduce:animate-none" />
            {t("docReader.reading")}
          </p>
        )}
        {state.kind === "error" && <p className="rounded-xl bg-[#FDECEF] p-2.5 text-xs text-[#C62828]">{t(state.key)}</p>}
        {state.kind === "done" && (
          <div data-testid="doc-result" className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Pill variant={STATUS_PILL[state.result.status]} label={t(`docReader.status_${state.result.status}`)} />
              {state.result.reader === "simulated" && <Pill variant="simulated" label={t("docReader.simulatedOcr")} />}
              {state.result.reader === "ai" && <span className="text-[11px] font-semibold text-[#5B6475]">{t("docReader.aiRead")}</span>}
            </div>

            {state.result.fields.length > 0 && (
              <dl className="space-y-2">
                {state.result.fields.map((f) => {
                  const pct = Math.round(f.confidence * 100);
                  return (
                    <div key={f.name} className="text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-[#5B6475]">{t(`docReader.field_${f.name}`)}</dt>
                        <dd className="font-mono font-semibold text-[#0F1A2E] text-right break-all">{f.value}</dd>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <div className="h-1.5 flex-1 rounded-full bg-[#F4F5F8] overflow-hidden">
                          <div className={`h-full rounded-full ${f.confidence >= MIN_CONFIDENCE ? "bg-[#12805C]" : "bg-[#B7791F]"}`} style={{ width: `${pct}%` }} />
                        </div>
                        <span className="w-9 text-right text-[11px] text-[#5B6475]">{pct}%</span>
                      </div>
                    </div>
                  );
                })}
              </dl>
            )}

            <div className="rounded-xl bg-[#F4F5F8] p-3 text-xs text-[#0F1A2E] space-y-1.5">
              <p>{state.result.reason[locale] || state.result.reason.en}</p>
              <p className="text-[11px] text-[#5B6475]">
                {t("docReader.rule")}{" "}
                {state.result.ruleCodes.map((code) => (
                  <a key={code} href={`/trust#rule-${code}`} className="font-mono underline mr-1.5">
                    {code}
                  </a>
                ))}
              </p>
              {state.result.fix && <p className="text-[#5B6475]">{state.result.fix[locale] || state.result.fix.en}</p>}
            </div>

            <p className="text-[11px] text-[#5B6475]" data-testid="doc-saved">
              {state.result.saved ? t("docReader.saved") : t("docReader.notSaved")}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
