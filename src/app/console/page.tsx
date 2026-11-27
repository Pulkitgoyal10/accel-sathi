"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  PhoneCall,
  Clock,
  Sparkles,
  Search,
  CheckCircle2,
  AlertCircle,
  UserCheck,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { LiveNowPanel } from "@/components/console/LiveNowPanel";
import { ReviewQueue } from "@/components/console/ReviewQueue";

// Seeded PRNG (Mulberry32) for deterministic 40 synthetic demo leads
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SyntheticLead {
  id: string;
  rank: number;
  maskedPhone: string;
  segment: string;
  source: string;
  cityTier: string;
  city: string;
  hasGstin: boolean;
  score: number;
  criteria: [string, string, string];
}

const SEGMENTS = [
  "Micro Retail",
  "Small Services",
  "Professional Offices",
  "Light Manufacturing",
  "Restaurants & Cafes",
  "Healthcare & Clinics",
];

const SOURCES = [
  "WhatsApp Inbound",
  "Web Self-Serve",
  "Customer Referral",
  "Outbound Telesales",
  "Field Sales Direct",
];

const CITIES = [
  { name: "Bengaluru", tier: "Tier 1" },
  { name: "Delhi NCR", tier: "Tier 1" },
  { name: "Mumbai", tier: "Tier 1" },
  { name: "Pune", tier: "Tier 1" },
  { name: "Jaipur", tier: "Tier 2" },
  { name: "Lucknow", tier: "Tier 2" },
  { name: "Indore", tier: "Tier 2" },
  { name: "Ludhiana", tier: "Tier 2" },
  { name: "Rohtak", tier: "Tier 3" },
  { name: "Vapi", tier: "Tier 3" },
];

function generateSyntheticLeads(): SyntheticLead[] {
  const prng = mulberry32(20260715);
  const leads: SyntheticLead[] = [];

  for (let i = 1; i <= 40; i++) {
    // Generate phone
    const p1 = Math.floor(prng() * 4) + 6; // 6 to 9
    const pEnd = Math.floor(prng() * 900 + 100);
    const maskedPhone = `+91 ${p1}${Math.floor(prng() * 9)}*** **${pEnd}`;

    // Segment
    const segIdx = Math.floor(prng() * SEGMENTS.length);
    const segment = SEGMENTS[segIdx];

    // Source
    const srcIdx = Math.floor(prng() * SOURCES.length);
    const source = SOURCES[srcIdx];

    // City & Tier
    const cityObj = CITIES[Math.floor(prng() * CITIES.length)];

    // GSTIN status (Micro retail has lower GSTIN probability)
    const gstProb = segment === "Micro Retail" ? 0.52 : 0.85;
    const hasGstin = prng() < gstProb;

    // Transparent Scoring Model derived from aggregates.json
    // 1. GSTIN multiplier (4.66x lift in aggregates: 9.6% vs 2.0%)
    const gstScore = hasGstin ? 35 : 5;
    const gstCrit = hasGstin
      ? "+35 pts: GSTIN registered (4.66x system conversion multiplier)"
      : "+5 pts: GSTIN-free candidate (eligible for 15 catalog items)";

    // 2. Source conversion efficiency (from aggregates: WhatsApp 12.4%, Field 4.1%)
    let srcScore = 10;
    let srcCrit = "+10 pts: Outbound Telesales source";
    if (source === "WhatsApp Inbound") {
      srcScore = 30;
      srcCrit = "+30 pts: WhatsApp Inbound (12.4% conversion, lowest CAC)";
    } else if (source === "Web Self-Serve") {
      srcScore = 22;
      srcCrit = "+22 pts: Web Self-Serve (9.8% conversion)";
    } else if (source === "Customer Referral") {
      srcScore = 25;
      srcCrit = "+25 pts: Customer Referral (high intent, 11.2% conv)";
    } else if (source === "Field Sales Direct") {
      srcScore = 5;
      srcCrit = "+5 pts: Field Sales (manual rep touchpoint)";
    }

    // 3. Segment economics (from aggregates: Offices 11.0%, Services 8.4%, Micro 4.0%)
    let segScore = 10;
    let segCrit = "+10 pts: Micro Retail segment (high lead volume)";
    if (segment === "Professional Offices") {
      segScore = 25;
      segCrit = "+25 pts: Professional Offices (highest conversion: 11.0%)";
    } else if (segment === "Small Services") {
      segScore = 20;
      segCrit = "+20 pts: Small Services (8.4% conversion rate)";
    } else if (segment === "Healthcare & Clinics") {
      segScore = 18;
      segCrit = "+18 pts: Healthcare/Clinics (mission-critical uptime need)";
    } else if (segment === "Restaurants & Cafes") {
      segScore = 16;
      segCrit = "+16 pts: Hospitality & Dining (POS Wi-Fi dependency)";
    } else if (segment === "Light Manufacturing") {
      segScore = 14;
      segCrit = "+14 pts: Light Manufacturing (multi-site line demand)";
    }

    // Tier score bonus
    const tierScore = cityObj.tier === "Tier 1" ? 10 : cityObj.tier === "Tier 2" ? 6 : 2;

    const totalRaw = gstScore + srcScore + segScore + tierScore;
    const score = Math.min(98, Math.max(22, totalRaw));

    leads.push({
      id: `LEAD-SYN-${1000 + i}`,
      rank: 0,
      maskedPhone,
      segment,
      source,
      cityTier: cityObj.tier,
      city: cityObj.name,
      hasGstin,
      score,
      criteria: [gstCrit, srcCrit, segCrit],
    });
  }

  // Sort by score descending and assign rank
  leads.sort((a, b) => b.score - a.score);
  leads.forEach((l, idx) => {
    l.rank = idx + 1;
  });

  return leads;
}

interface CallbackItem {
  id: string;
  timestamp: string;
  reason: string;
  lang: string;
  channel: string;
  status: string;
  slaMinutes?: number;
}

const DEFAULT_CALLBACKS: CallbackItem[] = [
  {
    id: "CB-8492",
    timestamp: "10:14 AM",
    reason: "Wants consultation on 3-branch static IP & dual-WAN fallback for accounting firm",
    lang: "EN",
    channel: "Step 2 Advisor",
    status: "Pending",
    slaMinutes: 45,
  },
  {
    id: "CB-7120",
    timestamp: "09:30 AM",
    reason: "Kirana owner requested Punjabi callback regarding shop CCTV bundle without GSTIN",
    lang: "PA",
    channel: "Step 5 Tracker",
    status: "Pending",
    slaMinutes: 85,
  },
];

export default function ConsolePage() {
  const [activeTab, setActiveTab] = useState<"handoff" | "propensity">("handoff");
  const [callbacks, setCallbacks] = useState<CallbackItem[]>(DEFAULT_CALLBACKS);
  const [syntheticLeads] = useState<SyntheticLead[]>(() => generateSyntheticLeads());
  const [filterSegment, setFilterSegment] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Load session callbacks from sessionStorage
  useEffect(() => {
    document.title = "Agent Operations Console · Accel Sathi";
    if (typeof window !== "undefined") {
      try {
        const stored = sessionStorage.getItem("accel_sathi_callbacks");
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            // Merge session callbacks with defaults (avoid duplicate IDs)
            const ids = new Set(parsed.map((p) => p.id));
            const merged = [...parsed, ...DEFAULT_CALLBACKS.filter((d) => !ids.has(d.id))];
            setCallbacks(merged);
          }
        }
      } catch {}
    }
  }, []);

  function handleMarkContacted(id: string) {
    setCallbacks((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status: "Contacted" } : c))
    );
  }

  const filteredLeads = syntheticLeads.filter((lead) => {
    if (filterSegment !== "all" && lead.segment !== filterSegment) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        lead.maskedPhone.toLowerCase().includes(q) ||
        lead.segment.toLowerCase().includes(q) ||
        lead.source.toLowerCase().includes(q) ||
        lead.city.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="container py-8 max-w-5xl space-y-6">
      {/* Page Header */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full bg-[var(--color-brand-tint)] px-3 py-1 text-xs font-semibold text-[var(--color-brand)]">
            Airtel SYNC · Agent Operations Console
          </span>
          <Pill variant="simulated">Simulated Environment</Pill>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-ink)]">
          Business Advisor Console
        </h1>
        <p className="text-xs sm:text-sm text-[var(--color-muted)] max-w-2xl leading-relaxed">
          Operational workspace for enterprise support desks: manage user-initiated
          human hand-offs within the 2-hour SLA and explore explainable lead propensity scoring.
        </p>
      </div>

      {/* Live demand feed: orders from this demo deployment */}
      <LiveNowPanel />

      {/* V7b: KYC human review. The server answers only a reviewer. */}
      <ReviewQueue />

      {/* Navigation Tabs */}
      <div className="flex border-b border-[var(--color-border)] gap-2">
        <button
          onClick={() => setActiveTab("handoff")}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === "handoff"
              ? "border-[var(--color-brand)] text-[var(--color-brand)]"
              : "border-transparent text-[var(--color-muted)] hover:text-[var(--color-ink)]"
          }`}
        >
          <PhoneCall className="w-4 h-4" />
          <span>Hand-Off Queue</span>
          <span className="ml-1 px-2 py-0.5 rounded-full text-[11px] bg-[var(--color-brand-tint)] text-[var(--color-brand)] font-bold">
            {callbacks.filter((c) => c.status === "Pending").length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("propensity")}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === "propensity"
              ? "border-[var(--color-brand)] text-[var(--color-brand)]"
              : "border-transparent text-[var(--color-muted)] hover:text-[var(--color-ink)]"
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Propensity Ranking</span>
          <span className="ml-1 px-2 py-0.5 rounded-full text-[11px] bg-slate-100 text-slate-700 font-bold">
            40 Demo Leads
          </span>
        </button>
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* TAB 1: HAND-OFF QUEUE */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {activeTab === "handoff" && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="p-4 rounded-xl bg-white border border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[var(--color-ink)] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--color-brand)]" />
                Live Session Callback Requests (2-Hour SLA)
              </h2>
              <p className="text-xs text-[var(--color-muted)]">
                Per the <strong>Forget Principle</strong>, the server stores no personal data.
                Callbacks triggered from your session in Step 2 or Step 5 appear here.
              </p>
            </div>
            <Pill variant="simulated">In-Memory Tab State</Pill>
          </div>

          <div className="space-y-3">
            {callbacks.length === 0 ? (
              <Card className="p-8 text-center text-sm text-[var(--color-muted)]">
                No callback requests in queue. Trigger a hand-off from Step 2 or Step 5 to view it here.
              </Card>
            ) : (
              callbacks.map((cb) => (
                <Card
                  key={cb.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-[var(--color-brand)] transition-colors"
              >
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[var(--color-ink)] bg-[var(--color-background)] px-2 py-0.5 rounded border border-[var(--color-border)]">
                      {cb.id}
                    </span>
                    <span className="text-xs text-[var(--color-muted)]">
                      Requested at {cb.timestamp}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold">
                      Lang: {cb.lang}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {cb.channel}
                    </span>
                    {cb.status === "Pending" ? (
                      <Pill variant="incomplete">SLA &lt; 120 min</Pill>
                    ) : (
                      <Pill variant="valid">Contacted</Pill>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-[var(--color-ink)] font-medium leading-relaxed">
                    &ldquo;{cb.reason}&rdquo;
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {cb.status === "Pending" ? (
                    <Button
                      size="sm"
                      onClick={() => handleMarkContacted(cb.id)}
                      className="text-xs"
                    >
                      <UserCheck className="w-3.5 h-3.5 mr-1" />
                      Mark Contacted
                    </Button>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs text-emerald-600 font-semibold">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Completed</span>
                    </div>
                  )}
                </div>
              </Card>
            )))}
          </div>

          <div className="p-4 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] text-xs text-[var(--color-muted)] space-y-1">
            <p className="font-bold text-[var(--color-ink)]">How to test this live:</p>
            <p>
              Navigate to <Link href="/journey" className="text-[var(--color-brand)] underline">Step 2 (Advisor)</Link> or <Link href="/journey" className="text-[var(--color-brand)] underline">Step 5 (Live Tracker)</Link> and tap <strong>&ldquo;Talk to a person&rdquo;</strong>.
              Your callback will immediately be queued here in real-time.
            </p>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* TAB 2: PROPENSITY RANKING */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {activeTab === "propensity" && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Explicit Mandated Banner */}
          <div className="p-4 rounded-xl bg-amber-50 border-2 border-amber-300 text-amber-900 flex items-start gap-3 shadow-sm">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <h2 className="text-sm font-black uppercase tracking-wide">
                Synthetic leads for demonstration
              </h2>
              <p className="text-xs text-amber-800 leading-relaxed">
                Ranked using transparent statistical rules derived directly from our 5,000-lead audit in <code>aggregates.json</code>.
                No black-box machine learning: every score is mathematically explained by segment economics, GSTIN multiplier, and channel performance.
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="p-4 bg-white rounded-xl border border-[var(--color-border)] flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-[var(--color-muted)]" />
              <input
                type="text"
                placeholder="Search phone, city, segment..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-[var(--color-border)] focus:outline-none focus:border-[var(--color-brand)]"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--color-muted)] font-medium">Segment:</span>
              <select
                value={filterSegment}
                onChange={(e) => setFilterSegment(e.target.value)}
                className="text-xs py-1.5 px-2.5 rounded-lg border border-[var(--color-border)] bg-white text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-brand)]"
              >
                <option value="all">All Segments</option>
                {SEGMENTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Leads Table / Cards */}
          <Card className="overflow-hidden p-0">
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Customer Hand-off Queue">
              <table className="w-full text-left text-xs min-w-[700px]">
                <thead className="bg-[var(--color-background)] border-b border-[var(--color-border)] text-[var(--color-muted)] font-semibold">
                  <tr>
                    <th className="py-3 px-4">Rank</th>
                    <th className="py-3 px-3">Lead Phone</th>
                    <th className="py-3 px-3">Segment & City</th>
                    <th className="py-3 px-3">Lead Source</th>
                    <th className="py-3 px-3">GSTIN Status</th>
                    <th className="py-3 px-3 text-right">Propensity Score</th>
                    <th className="py-3 px-4">Top 3 Explainable Scoring Drivers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {filteredLeads.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-sm text-[var(--color-muted)]">
                        No synthetic leads match the selected segment or search query.
                      </td>
                    </tr>
                  ) : (
                    filteredLeads.map((lead) => (
                    <tr
                      key={lead.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      {/* Rank */}
                      <td className="py-3 px-4 font-bold">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-black ${
                            lead.rank <= 3
                              ? "bg-amber-100 text-amber-900 border border-amber-300"
                              : lead.rank <= 10
                              ? "bg-emerald-100 text-emerald-900"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {lead.rank}
                        </span>
                      </td>

                      {/* Masked Phone */}
                      <td className="py-3 px-3 font-mono font-semibold text-[var(--color-ink)]">
                        {lead.maskedPhone}
                      </td>

                      {/* Segment & City */}
                      <td className="py-3 px-3">
                        <p className="font-semibold text-[var(--color-ink)]">{lead.segment}</p>
                        <p className="text-[11px] text-[var(--color-muted)]">
                          {lead.city} ({lead.cityTier})
                        </p>
                      </td>

                      {/* Source */}
                      <td className="py-3 px-3">
                        <span className="font-medium text-[var(--color-ink)]">
                          {lead.source}
                        </span>
                      </td>

                      {/* GSTIN */}
                      <td className="py-3 px-3">
                        {lead.hasGstin ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded">
                            <CheckCircle2 className="w-3 h-3" /> Yes
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-muted)] bg-slate-100 px-2 py-0.5 rounded">
                            Optional (No GST)
                          </span>
                        )}
                      </td>

                      {/* Score */}
                      <td className="py-3 px-3 text-right">
                        <span
                          className={`text-sm font-black px-2.5 py-1 rounded-lg ${
                            lead.score >= 80
                              ? "bg-emerald-100 text-emerald-800"
                              : lead.score >= 60
                              ? "bg-blue-100 text-blue-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {lead.score} / 100
                        </span>
                      </td>

                      {/* Transparent Criteria */}
                      <td className="py-3 px-4 max-w-xs">
                        <ul className="space-y-0.5 text-[10px] text-[var(--color-muted)]">
                          <li className="text-[var(--color-ink)] font-medium">• {lead.criteria[0]}</li>
                          <li>• {lead.criteria[1]}</li>
                          <li>• {lead.criteria[2]}</li>
                        </ul>
                      </td>
                    </tr>
                  )))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
