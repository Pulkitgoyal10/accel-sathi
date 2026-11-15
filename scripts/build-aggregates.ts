/**
 * scripts/build-aggregates.ts
 *
 * Reads data/raw/smb_leads.csv (offline only) and outputs ONLY aggregated statistical
 * tables into src/data/aggregates.json. Never outputs any row-level lead records.
 */

import fs from "fs";
import path from "path";

const CSV_PATH = path.resolve(process.cwd(), "data/raw/smb_leads.csv");
const OUT_PATH = path.resolve(process.cwd(), "src/data/aggregates.json");

interface LeadRow {
  lead_id: string;
  created_date: string;
  lead_source: string;
  business_name: string;
  business_type: string;
  segment: string;
  city: string;
  city_tier: string;
  state: string;
  preferred_language: string;
  employee_count: string;
  num_sites: string;
  annual_turnover_band: string;
  has_gstin: string;
  gstin: string;
  has_udyam: string;
  udyam_number: string;
  current_internet: string;
  current_provider: string;
  monthly_telecom_spend_inr: string;
  products_of_interest: string;
  contact_name: string;
  contact_role: string;
  stage_reached: string;
  outcome: string;
  drop_reason: string;
  contacted_date: string;
  needs_assessed_date: string;
  quote_accepted_date: string;
  kyc_complete_date: string;
  activated_date: string;
  days_lead_to_activation: string;
  customer_follow_up_calls: string;
  bundle_products: string;
  monthly_bundle_value_inr: string;
  one_time_setup_inr: string;
  contract_months: string;
  churned_within_6_months: string;
  nps_score: string;
  acquisition_cost_inr: string;
}

function parseCsv(content: string): LeadRow[] {
  const lines = content.trim().split(/\r?\n/);
  const headers = lines[0].split(",").map((h) => h.trim());
  const rows: LeadRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const values = line.split(",");
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx] ?? "";
    });
    rows.push(row as unknown as LeadRow);
  }
  return rows;
}

function run() {
  console.log("[Aggregates] Reading smb_leads.csv from:", CSV_PATH);
  if (!fs.existsSync(CSV_PATH)) {
    throw new Error(`smb_leads.csv not found at ${CSV_PATH}. Ensure data pack is extracted.`);
  }

  const raw = fs.readFileSync(CSV_PATH, "utf8");
  const leads = parseCsv(raw);
  const totalLeads = leads.length;

  console.log(`[Aggregates] Processing ${totalLeads} lead rows...`);

  // 1. Funnel Stages & Conversion Rates
  const fLeads = totalLeads;
  const fContacted = leads.filter((l) => l.contacted_date).length;
  const fNeeds = leads.filter((l) => l.needs_assessed_date).length;
  const fQuote = leads.filter((l) => l.quote_accepted_date).length;
  const fKyc = leads.filter((l) => l.kyc_complete_date).length;
  const fActive = leads.filter((l) => l.outcome === "Activated").length;

  const funnel = {
    totalLeads: fLeads,
    counts: {
      leads: fLeads,
      contacted: fContacted,
      needsAssessed: fNeeds,
      quoteAccepted: fQuote,
      kycComplete: fKyc,
      activated: fActive,
    },
    stepRates: {
      leadToContact: Number((fContacted / fLeads * 100).toFixed(2)),
      contactToNeeds: Number((fNeeds / fContacted * 100).toFixed(2)),
      needsToQuote: Number((fQuote / fNeeds * 100).toFixed(2)),
      quoteToKyc: Number((fKyc / fQuote * 100).toFixed(2)),
      kycToActive: Number((fActive / fKyc * 100).toFixed(2)),
    },
    overallConversionRate: Number((fActive / fLeads * 100).toFixed(2)),
  };

  // 2. Drop Reasons by Stage
  const dropReasonsByStage: Record<string, Record<string, number>> = {
    Lead: {},
    Contacted: {},
    "Needs assessed": {},
    "Quote accepted": {},
    "KYC complete": {},
  };

  leads.forEach((l) => {
    if (l.drop_reason && dropReasonsByStage[l.stage_reached]) {
      const stageMap = dropReasonsByStage[l.stage_reached];
      stageMap[l.drop_reason] = (stageMap[l.drop_reason] || 0) + 1;
    }
  });

  // 3. Avoidable in a Digital Journey Groups
  // visits 827 (no time for visit 531 + none scheduled 296)
  // slow/complex quote 385 (complex 206 + long 179)
  // paperwork at KYC 273 (missing docs 94 + long paperwork 79 + signatory 53 + details mismatch 47)
  const noTimeForVisit = dropReasonsByStage.Contacted["Owner had no time for a visit"] || 0;
  const visitNotScheduled = dropReasonsByStage.Contacted["Visit not scheduled by sales"] || 0;
  const visitsGroup = noTimeForVisit + visitNotScheduled;

  const quoteTooComplex = dropReasonsByStage["Needs assessed"]["Quote too complex to understand"] || 0;
  const quoteTookTooLong = dropReasonsByStage["Needs assessed"]["Quote took too long to arrive"] || 0;
  const quoteGroup = quoteTooComplex + quoteTookTooLong;

  const missingDocs = dropReasonsByStage["Quote accepted"]["Missing GST or Udyam document"] || 0;
  const paperworkTooLong = dropReasonsByStage["Quote accepted"]["Found paperwork too long"] || 0;
  const signatoryUnavailable = dropReasonsByStage["Quote accepted"]["Authorised signatory not available"] || 0;
  const detailsMismatch = dropReasonsByStage["Quote accepted"]["Document details did not match"] || 0;
  const kycPaperworkGroup = missingDocs + paperworkTooLong + signatoryUnavailable + detailsMismatch;

  const totalAvoidableDrops = visitsGroup + quoteGroup + kycPaperworkGroup;
  const totalDrops = leads.filter((l) => l.outcome === "Dropped").length;

  const avoidableLeaks = {
    totalDrops,
    totalAvoidable: totalAvoidableDrops,
    avoidablePercent: Number((totalAvoidableDrops / totalDrops * 100).toFixed(1)),
    groups: [
      {
        category: "visits",
        label: "Physical Sales Visits Bottlenecks",
        total: visitsGroup,
        subReasons: {
          "Owner had no time for a visit": noTimeForVisit,
          "Visit not scheduled by sales": visitNotScheduled,
        },
        remedy: "Replaced by instant self-serve AI Advisor available 24/7 in Hindi/Punjabi/English.",
      },
      {
        category: "quote",
        label: "Slow or Complex Quoting",
        total: quoteGroup,
        subReasons: {
          "Quote too complex to understand": quoteTooComplex,
          "Quote took too long to arrive": quoteTookTooLong,
        },
        remedy: "One transparent all-in monthly bill calculated instantly with rule explanations.",
      },
      {
        category: "kyc_paperwork",
        label: "Paperwork Friction at KYC",
        total: kycPaperworkGroup,
        subReasons: {
          "Missing GST or Udyam document": missingDocs,
          "Found paperwork too long": paperworkTooLong,
          "Authorised signatory not available": signatoryUnavailable,
          "Document details did not match": detailsMismatch,
        },
        remedy: "Instant OCR extraction, tolerant name matching, DigiLocker fast-track, and e-Sign.",
      },
    ],
  };

  // 4. Segment Table
  interface SegmentAcc {
    leads: number;
    activated: number;
    totalSpend: number;
    totalMonthlyBundle: number;
    bundleCount: number;
    hasGst: number;
    hasGstActive: number;
    noGst: number;
    noGstActive: number;
  }
  const segMap: Record<string, SegmentAcc> = {};

  leads.forEach((l) => {
    const s = l.segment;
    if (!segMap[s]) {
      segMap[s] = {
        leads: 0,
        activated: 0,
        totalSpend: 0,
        totalMonthlyBundle: 0,
        bundleCount: 0,
        hasGst: 0,
        hasGstActive: 0,
        noGst: 0,
        noGstActive: 0,
      };
    }
    const acc = segMap[s];
    acc.leads++;
    acc.totalSpend += Number(l.acquisition_cost_inr || 0);

    const isAct = l.outcome === "Activated";
    if (isAct) {
      acc.activated++;
      acc.totalMonthlyBundle += Number(l.monthly_bundle_value_inr || 0);
      acc.bundleCount++;
    }

    if (l.has_gstin === "Y") {
      acc.hasGst++;
      if (isAct) acc.hasGstActive++;
    } else {
      acc.noGst++;
      if (isAct) acc.noGstActive++;
    }
  });

  const segmentTable = Object.entries(segMap).map(([segment, s]) => {
    const cac = Math.round(s.totalSpend / s.activated);
    const avgMonthly = Math.round(s.totalMonthlyBundle / s.bundleCount);
    const payback = Number((cac / avgMonthly).toFixed(1));
    return {
      segment,
      leads: s.leads,
      shareOfLeadsPercent: Number((s.leads / totalLeads * 100).toFixed(1)),
      activated: s.activated,
      conversionRatePercent: Number((s.activated / s.leads * 100).toFixed(1)),
      cacInr: cac,
      avgMonthlyBundleInr: avgMonthly,
      paybackMonths: payback,
      withGstin: {
        leads: s.hasGst,
        activated: s.hasGstActive,
        ratePercent: Number((s.hasGstActive / s.hasGst * 100).toFixed(1)),
      },
      withoutGstin: {
        leads: s.noGst,
        activated: s.noGstActive,
        ratePercent: Number((s.noGstActive / (s.noGst || 1) * 100).toFixed(1)),
      },
    };
  });

  // 5. GSTIN Effect Overall
  let withGstinCount = 0;
  let withGstinActive = 0;
  let noGstinCount = 0;
  let noGstinActive = 0;

  leads.forEach((l) => {
    if (l.has_gstin === "Y") {
      withGstinCount++;
      if (l.outcome === "Activated") withGstinActive++;
    } else {
      noGstinCount++;
      if (l.outcome === "Activated") noGstinActive++;
    }
  });

  const gstinEffect = {
    overall: {
      withGstin: {
        leads: withGstinCount,
        activated: withGstinActive,
        ratePercent: Number((withGstinActive / withGstinCount * 100).toFixed(1)),
      },
      withoutGstin: {
        leads: noGstinCount,
        activated: noGstinActive,
        ratePercent: Number((noGstinActive / noGstinCount * 100).toFixed(1)),
      },
      liftMultiplier: Number(((withGstinActive / withGstinCount) / (noGstinActive / noGstinCount)).toFixed(2)),
    },
    withinSegments: segmentTable.map((s) => ({
      segment: s.segment,
      withGstinRate: s.withGstin.ratePercent,
      withoutGstinRate: s.withoutGstin.ratePercent,
      gapPercentPoints: Number((s.withGstin.ratePercent - s.withoutGstin.ratePercent).toFixed(1)),
    })),
  };

  // 6. Channel Conversion & CAC
  const chMap: Record<string, { leads: number; activated: number; spend: number }> = {};
  leads.forEach((l) => {
    const ch = l.lead_source;
    if (!chMap[ch]) chMap[ch] = { leads: 0, activated: 0, spend: 0 };
    chMap[ch].leads++;
    chMap[ch].spend += Number(l.acquisition_cost_inr || 0);
    if (l.outcome === "Activated") chMap[ch].activated++;
  });

  const channelPerformance = Object.entries(chMap).map(([channel, c]) => ({
    channel,
    leads: c.leads,
    activated: c.activated,
    conversionRatePercent: Number((c.activated / c.leads * 100).toFixed(1)),
    totalSpendInr: c.spend,
    cacInr: Math.round(c.spend / c.activated),
  })).sort((a, b) => b.leads - a.leads);

  // 7. NPS by Installation Time Band
  const activatedLeads = leads.filter((l) => l.outcome === "Activated");
  const installBands = {
    "Under 8 days": { count: 0, totalNps: 0, promoters: 0, detractors: 0 },
    "8 to 14 days": { count: 0, totalNps: 0, promoters: 0, detractors: 0 },
    "15 to 21 days": { count: 0, totalNps: 0, promoters: 0, detractors: 0 },
    "Over 21 days": { count: 0, totalNps: 0, promoters: 0, detractors: 0 },
  };

  let totalInstallDays = 0;
  activatedLeads.forEach((l) => {
    const d = Number(l.days_lead_to_activation);
    const nps = Number(l.nps_score);
    totalInstallDays += d;

    let key: keyof typeof installBands = "Over 21 days";
    if (d <= 7) key = "Under 8 days";
    else if (d <= 14) key = "8 to 14 days";
    else if (d <= 21) key = "15 to 21 days";

    const b = installBands[key];
    b.count++;
    b.totalNps += nps;
    if (nps >= 9) b.promoters++;
    else if (nps <= 6) b.detractors++;
  });

  const npsByInstallDays = Object.entries(installBands).map(([band, b]) => ({
    band,
    activatedCount: b.count,
    avgScore: b.count > 0 ? Number((b.totalNps / b.count).toFixed(1)) : 0,
    netNpsScore: b.count > 0 ? Math.round((b.promoters - b.detractors) / b.count * 100) : 0,
  }));

  const avgInstallationDays = Number((totalInstallDays / activatedLeads.length).toFixed(1));

  // 8. Churn by Chase-Call Count
  const chaseMap: Record<number, { count: number; churned: number }> = {};
  let totalChaseCalls = 0;
  activatedLeads.forEach((l) => {
    const calls = Number(l.customer_follow_up_calls || 0);
    totalChaseCalls += calls;
    if (!chaseMap[calls]) chaseMap[calls] = { count: 0, churned: 0 };
    chaseMap[calls].count++;
    if (l.churned_within_6_months === "Y") chaseMap[calls].churned++;
  });

  const churnByChaseCalls = Object.entries(chaseMap)
    .map(([callsStr, c]) => ({
      chaseCalls: Number(callsStr),
      customers: c.count,
      churned: c.churned,
      churnRatePercent: Number((c.churned / c.count * 100).toFixed(1)),
    }))
    .sort((a, b) => a.chaseCalls - b.chaseCalls);

  const avgChaseCalls = Number((totalChaseCalls / activatedLeads.length).toFixed(1));

  // 9. Language Mix across all 5000 leads
  const langCount: Record<string, number> = {};
  leads.forEach((l) => {
    const lang = l.preferred_language || "Other";
    langCount[lang] = (langCount[lang] || 0) + 1;
  });

  const languageMix = Object.entries(langCount)
    .map(([language, count]) => ({
      language,
      count,
      sharePercent: Number((count / totalLeads * 100).toFixed(1)),
    }))
    .sort((a, b) => b.count - a.count);

  // 10. Scenario Table (Targets vs Deck)
  const budgetInr = leads.reduce((sum, l) => sum + Number(l.acquisition_cost_inr || 0), 0); // 5,539,640 INR

  const scenarioDefinitions = [
    {
      name: "Today",
      label: "Today (Baseline)",
      rates: [68.12, 57.96, 43.62, 68.29, 62.59],
      deckCustomers: 368,
      deckCacInr: 15053,
      isTarget: false,
    },
    {
      name: "Conservative",
      label: "Conservative Target",
      rates: [69, 60, 45, 72, 65],
      deckCustomers: 436,
      deckCacInr: 12700,
      isTarget: true,
    },
    {
      name: "Base",
      label: "Base Target",
      rates: [69, 61, 46, 74, 66],
      deckCustomers: 473,
      deckCacInr: 11700,
      isTarget: true,
    },
    {
      name: "Stretch",
      label: "Stretch Target",
      rates: [70, 63, 47, 80, 70],
      deckCustomers: 580,
      deckCacInr: 9550,
      isTarget: true,
    },
  ];

  console.log("\n--- Scenario Calculations vs Deck Values ---");
  const scenarioTable = scenarioDefinitions.map((sc) => {
    let count = 5000;
    for (const r of sc.rates) {
      count = count * (r / 100);
    }
    const computedCustomers = Math.round(count);
    const computedCac = Math.round(budgetInr / count);
    const customerDiff = computedCustomers - sc.deckCustomers;
    const cacDiff = computedCac - sc.deckCacInr;

    console.log(
      `${sc.name.padEnd(12)}: Rates [${sc.rates.join("|")}] => ` +
      `Computed Customers: ${computedCustomers} (Deck: ${sc.deckCustomers}, Diff: ${customerDiff >= 0 ? "+" : ""}${customerDiff}), ` +
      `Computed CAC: ₹${computedCac.toLocaleString("en-IN")} (Deck: ₹${sc.deckCacInr.toLocaleString("en-IN")}, Diff: ${cacDiff >= 0 ? "+" : ""}₹${cacDiff})`
    );

    return {
      name: sc.name,
      label: sc.label,
      ratesString: sc.rates.join(" | "),
      rates: sc.rates,
      computedCustomers,
      deckCustomers: sc.deckCustomers,
      customerDifference: customerDiff,
      computedCacInr: computedCac,
      deckCacInr: sc.deckCacInr,
      cacDifferenceInr: cacDiff,
      budgetInr,
      isTarget: sc.isTarget,
    };
  });

  // 11. Stop-Rule Gates (3 Strategic Gates per Track A specifications)
  const gates = [
    {
      gateId: "gate_1",
      name: "Gate 1 (Day 90 Pilot)",
      stage: "Pilot Phase",
      timing: "Day 90",
      targetMetric: "Digital lead-to-active ≥ 10.0%",
      baselineMetric: "Today: 7.4%",
      stopThreshold: "< 8.5%",
      stopRule: "Stop or pause digital roll-out if digital lead-to-active is below 8.5% after 90 days.",
    },
    {
      gateId: "gate_2",
      name: "Gate 2 (Month 6 Scale)",
      stage: "Channel Scaling",
      timing: "Month 6",
      targetMetric: "Digital CAC ≤ ₹10,000",
      baselineMetric: "Today: ₹15,053",
      stopThreshold: "> ₹12,000",
      stopRule: "Stop paid digital acquisition and freeze marketing budget if digital CAC exceeds ₹12,000.",
    },
    {
      gateId: "gate_3",
      name: "Gate 3 (Months 9–12 Expansion)",
      stage: "Micro-Retail & Ecosystem",
      timing: "Months 9 to 12",
      targetMetric: "Micro-retail active share ≥ 25.0%, Payback ≤ 7 months",
      baselineMetric: "Today: 6.8% active share, 10.1 mo payback",
      stopThreshold: "Active share < 20.0% or payback > 7 months",
      stopRule: "Cap micro-retail merchant acquisition if active share remains below 20.0% or payback exceeds 7 months.",
    },
  ];

  // Assemble committed aggregates object
  const aggregatesOutput = {
    metadata: {
      generatedAt: new Date().toISOString(),
      sourceFile: "data/raw/smb_leads.csv (offline aggregate)",
      totalLeadsProcessed: totalLeads,
      totalActivated: fActive,
      totalDrops,
      overallBudgetInr: budgetInr,
      avgInstallationDays,
      avgChaseCalls,
    },
    funnel,
    dropReasonsByStage,
    avoidableLeaks,
    segmentTable,
    gstinEffect,
    channelPerformance,
    npsByInstallDays,
    churnByChaseCalls,
    languageMix,
    scenarioTable,
    gates,
  };

  // Write to src/data/aggregates.json
  const outDir = path.dirname(OUT_PATH);
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  fs.writeFileSync(OUT_PATH, JSON.stringify(aggregatesOutput, null, 2), "utf8");
  console.log(`\n[Aggregates] Successfully wrote clean aggregates to: ${OUT_PATH}`);
}

run();
