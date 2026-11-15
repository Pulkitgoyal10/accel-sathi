import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import {
  Smartphone,
  ExternalLink,
  Sparkles,
  ShieldCheck,
  ArrowRight,
  MessageSquare,
  Zap,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Live Prototype & Mobile QR · Accel Sathi",
  description:
    "Scan the live QR code or open Accel Sathi on your mobile device. Airtel SYNC | YTL Hackathon 2026 Slide 7 demo link.",
};

export default async function PrototypePage() {
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://accel-sathi.vercel.app";

  const demoJourneyUrl = `${siteUrl}/journey?demo=1`;

  // Generate crisp SVG QR code at build/render time
  const qrSvg = await QRCode.toString(demoJourneyUrl, {
    type: "svg",
    color: {
      dark: "#0F1A2E",
      light: "#FFFFFF",
    },
    margin: 2,
    width: 260,
  });
  const qrDataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(qrSvg)}`;

  return (
    <div className="container py-8 sm:py-12 max-w-4xl mx-auto space-y-8 animate-fade-in">
      {/* Header */}
      <div className="text-center space-y-3">
        <div className="flex items-center justify-center gap-2">
          <Pill variant="simulated">Slide 7 Prototype Link</Pill>
          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900">
            Airtel SYNC · YTL Hackathon 2026
          </span>
        </div>
        <h1 className="text-2xl sm:text-4xl font-extrabold text-[var(--color-ink)] tracking-tight">
          Test Accel Sathi on Your Phone
        </h1>
        <p className="text-sm sm:text-base text-[var(--color-muted)] max-w-xl mx-auto leading-relaxed">
          Scan the QR code below using your mobile camera or tap the links to walk through the mobile-first, Hindi-first small business journey.
        </p>
      </div>

      {/* Main QR Card */}
      <Card className="p-6 sm:p-8 max-w-lg mx-auto text-center space-y-6 shadow-md border-[var(--color-border)]">
        <div className="flex items-center justify-center">
          <div className="p-3 bg-white rounded-2xl shadow-inner border border-[var(--color-border)] inline-block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt={`QR code linking to ${demoJourneyUrl}`}
              width={260}
              height={260}
              className="w-[220px] h-[220px] sm:w-[260px] sm:h-[260px]"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-center gap-2 text-xs font-bold text-[var(--color-brand)]">
            <Smartphone className="w-4 h-4" />
            <span>Pre-Configured with Demo Controls (?demo=1)</span>
          </div>
          <p className="text-xs text-[var(--color-muted)]">
            Includes floating persona switches, state reset, and accelerated 2.5s installation clock.
          </p>
        </div>

        {/* Direct Link Action */}
        <div className="pt-2">
          <Link
            href="/journey?demo=1"
            className="inline-flex items-center justify-center gap-2 w-full py-3.5 px-6 rounded-xl bg-[var(--color-brand)] text-white font-bold text-sm shadow-sm hover:opacity-95 transition-all min-h-[44px]"
          >
            <span>Open Demo Journey in Browser</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* URL Box */}
        <div className="p-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-left flex items-center justify-between gap-2">
          <span className="font-mono text-xs text-[var(--color-ink)] truncate">
            {demoJourneyUrl}
          </span>
          <span className="text-[10px] font-semibold text-[var(--color-muted)] shrink-0">
            Target URL
          </span>
        </div>
      </Card>

      {/* 3 Quick-Test Demo Personas for Judges */}
      <div className="space-y-4 max-w-2xl mx-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--color-ink)] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>Three Judge Demo Personas</span>
          </h2>
          <span className="text-xs text-[var(--color-muted)]">Selectable in Demo Menu</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Persona 1 */}
          <Card className="p-4 space-y-2 border-red-100 bg-gradient-to-b from-white to-red-50/30">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#9B001D]">Shop / Retail</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-[#9B001D] font-bold">
                हिन्दी
              </span>
            </div>
            <p className="text-xs text-[var(--color-ink)] font-semibold">
              2 Staff · No GSTIN
            </p>
            <p className="text-[11px] text-[var(--color-muted)] leading-snug">
              Uses GSTIN-free path (15/25 products). ₹6,642/mo bundle with POS soundbox.
            </p>
          </Card>

          {/* Persona 2 */}
          <Card className="p-4 space-y-2 border-emerald-100 bg-gradient-to-b from-white to-emerald-50/30">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-800">Clinic / Medical</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                English
              </span>
            </div>
            <p className="text-xs text-[var(--color-ink)] font-semibold">
              6 Staff · Active GST
            </p>
            <p className="text-[11px] text-[var(--color-muted)] leading-snug">
              Balaji Dental Care LLP (Tier 2). Voice PRI + Optical broadband + Security.
            </p>
          </Card>

          {/* Persona 3 */}
          <Card className="p-4 space-y-2 border-blue-100 bg-gradient-to-b from-white to-blue-50/30">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-blue-800">Factory / Mfg</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 font-bold">
                English
              </span>
            </div>
            <p className="text-xs text-[var(--color-ink)] font-semibold">
              25 Staff · Multi-site
            </p>
            <p className="text-[11px] text-[var(--color-muted)] leading-snug">
              Tier 1 Pune. Leased line + Cloud backup + Cybersecurity suite.
            </p>
          </Card>
        </div>
      </div>

      {/* Alternative Channels & Proof Links */}
      <div className="max-w-2xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
        <Link
          href="/whatsapp"
          className="p-3 rounded-xl border border-[var(--color-border)] bg-white hover:border-[#128C7E] text-center text-xs font-semibold text-[var(--color-ink)] hover:text-[#075E54] transition-colors flex flex-col items-center gap-1.5"
        >
          <MessageSquare className="w-4 h-4 text-[#128C7E]" />
          <span>WhatsApp Chat</span>
        </Link>

        <Link
          href="/impact"
          className="p-3 rounded-xl border border-[var(--color-border)] bg-white hover:border-emerald-600 text-center text-xs font-semibold text-[var(--color-ink)] hover:text-emerald-800 transition-colors flex flex-col items-center gap-1.5"
        >
          <Zap className="w-4 h-4 text-emerald-700" />
          <span>Impact Proof</span>
        </Link>

        <Link
          href="/trust"
          className="p-3 rounded-xl border border-[var(--color-border)] bg-white hover:border-slate-800 text-center text-xs font-semibold text-[var(--color-ink)] hover:text-slate-900 transition-colors flex flex-col items-center gap-1.5"
        >
          <ShieldCheck className="w-4 h-4 text-slate-700" />
          <span>Trust & DPDP</span>
        </Link>

        <Link
          href="/console"
          className="p-3 rounded-xl border border-[var(--color-border)] bg-white hover:border-amber-600 text-center text-xs font-semibold text-[var(--color-ink)] hover:text-amber-800 transition-colors flex flex-col items-center gap-1.5"
        >
          <ExternalLink className="w-4 h-4 text-amber-700" />
          <span>Agent Console</span>
        </Link>
      </div>
    </div>
  );
}
