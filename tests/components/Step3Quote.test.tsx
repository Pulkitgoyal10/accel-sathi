import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { LocaleProvider } from "@/context/LocaleContext";
import { Step3Quote } from "@/components/journey/Step3Quote";
import { RegistryTables } from "@/components/trust/RegistryTables";
import { RULE_REGISTRY } from "@/domain/rules";
import aggregates from "@/data/aggregates.json";
import type { AdvisorResultPayload } from "@/components/journey/Step2Advisor";
import type { BundleResult } from "@/domain/bundle";
import type { RankedAlternative } from "@/domain/ranking";

const bd = (price: number, fit: number, days: number) => ({
  price: { raw: price, weighted: 0 },
  segmentFit: { raw: fit, weighted: 0 },
  installSpeed: { raw: days, weighted: 0 },
  popularity: { raw: 0, weighted: 0 },
});

const broadband: RankedAlternative[] = [
  { productId: "PA", productName: "Winner Fibre", closeness: 1, rank: 1, breakdown: bd(999, 1, 2) },
  { productId: "PB", productName: "Second Fibre", closeness: 0.7338, rank: 2, breakdown: bd(1499, 1, 4) },
  { productId: "PC", productName: "Third Fibre", closeness: 0, rank: 3, breakdown: bd(2999, 0, 9) },
];

const bundle: BundleResult = {
  items: [
    {
      productId: "PA", productName: "Winner Fibre", category: "Connectivity", unit: "per site",
      quantity: 1, unitPriceInr: 999, totalMonthlyInr: 999, oneTimeSetupInr: 0, minContractMonths: 12,
      typicalInstallDays: 2, reason: "Best of 3 broadband options",
    },
    {
      productId: "PS", productName: "Solo Product", category: "Connectivity", unit: "per site",
      quantity: 1, unitPriceInr: 100, totalMonthlyInr: 100, oneTimeSetupInr: 0, minContractMonths: 12,
      typicalInstallDays: 3, reason: "Matched",
    },
  ],
  held: [],
  additionsForDependency: [],
  monthlyTotalInr: 1099,
  oneTimeSetupInr: 0,
  maxContractMonths: 12,
  maxTypicalInstallDays: 3,
  ranking: { broadband },
  notSelected: [{ productId: "PN", productName: "Enterprise Failover", reason: "Aimed at prof businesses, not micro. You can still add it." }],
};

const result = {
  profile: { cityTier: 2, employeeCount: 5, numSites: 1, hasGstin: false, gstinStatus: null, segment: "micro" },
  bundle,
  quote: {},
  explanation: "",
  source: "template",
} as unknown as AdvisorResultPayload;

function renderStep() {
  return render(
    <LocaleProvider>
      <Step3Quote initialResult={result} onProceedToKyc={() => {}} onBack={() => {}} onHandoffClick={() => {}} />
    </LocaleProvider>,
  );
}

describe("Step3Quote receipt: why this one + segment spend", () => {
  it("shows the segment spend line from aggregates.json", () => {
    renderStep();
    const row = aggregates.segmentTable.find(r => r.segment === "Micro retail & services")!;
    const expected = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(row.avgMonthlyBundleInr);
    const line = screen.getByTestId("segment-spend");
    expect(line).toHaveTextContent(`Typical monthly spend for Micro retail & services businesses: ${expected} (from our 5,000-lead audit)`);
  });

  it("offers 'Why this one?' only for slots with 2+ options, collapsed by default", () => {
    renderStep();
    const buttons = screen.getAllByRole("button", { name: /Why this one\?/ });
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(/Other options we compared/)).not.toBeInTheDocument();
  });

  it("expands to winner score and the other options with price, install days and fit", () => {
    renderStep();
    fireEvent.click(screen.getByRole("button", { name: /Why this one\?/ }));
    expect(screen.getByText("Match score 1.00 out of 1.00 (highest of 3 options)")).toBeInTheDocument();
    const list = screen.getByText(/Other options we compared/).parentElement!;
    const second = within(list).getByText(/Second Fibre/);
    expect(second).toHaveTextContent("₹1,499/month · 4-day install · fits your business type · score 0.73");
    const third = within(list).getByText(/Third Fibre/);
    expect(third).toHaveTextContent("₹2,999/month · 9-day install · not aimed at your business type · score 0.00");
  });

  it("lists products not picked for the business type, with the reason", () => {
    renderStep();
    fireEvent.click(screen.getByRole("button", { name: /Not picked for your business type/ }));
    expect(screen.getByText("Enterprise Failover")).toBeInTheDocument();
    expect(screen.getByText("Aimed at prof businesses, not micro. You can still add it.")).toBeInTheDocument();
  });
});

describe("Step3Quote receipt: decision trace", () => {
  it("shows only the first 8 characters of the trace ID", () => {
    const withTrace = { ...result, traceId: "3f2a9c1e-7b44-4d0a-9a55-1c2d3e4f5a6b" } as AdvisorResultPayload;
    render(
      <LocaleProvider>
        <Step3Quote initialResult={withTrace} onProceedToKyc={() => {}} onBack={() => {}} onHandoffClick={() => {}} />
      </LocaleProvider>,
    );
    const el = screen.getByTestId("decision-trace");
    expect(el).toHaveTextContent("Decision trace: 3f2a9c1e");
    expect(el.textContent).not.toContain("7b44");
  });

  it("shows no trace line when the response has none", () => {
    renderStep();
    expect(screen.queryByTestId("decision-trace")).not.toBeInTheDocument();
  });
});

describe("/trust registry tables", () => {
  it("renders one row per RULE_REGISTRY entry, labelled as generated, and marks roadmap items", () => {
    render(
      <LocaleProvider>
        <RegistryTables />
      </LocaleProvider>,
    );
    const table = screen.getByTestId("rule-registry");
    expect(within(table).getByText("Generated from the running rule registry")).toBeInTheDocument();
    for (const r of RULE_REGISTRY) expect(within(table).getByText(r.id)).toBeInTheDocument();
    const stride = screen.getByTestId("stride-table");
    expect(within(stride).getAllByText("Roadmap").length).toBeGreaterThan(0);
    expect(within(stride).getAllByText("Built").length).toBeGreaterThan(0);
  });
});
