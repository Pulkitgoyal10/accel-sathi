import React, { useEffect } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { LocaleProvider, useLocale } from "@/context/LocaleContext";
import type { Locale } from "@/lib/i18n";
import { Step3Quote } from "@/components/journey/Step3Quote";
import type { AdvisorResultPayload } from "@/components/journey/Step2Advisor";
import type { BundleResult } from "@/domain/bundle";
import { quote } from "@/domain/quote";

const bundle: BundleResult = {
  items: [
    {
      productId: "PA", productName: "Winner Fibre", category: "Connectivity", unit: "per site",
      quantity: 1, unitPriceInr: 1299, totalMonthlyInr: 1299, oneTimeSetupInr: 0, minContractMonths: 12,
      typicalInstallDays: 2, reason: "Matched",
    },
    {
      productId: "PS", productName: "Business SIM Pack", category: "Mobility", unit: "per SIM",
      quantity: 2, unitPriceInr: 199, totalMonthlyInr: 398, oneTimeSetupInr: 0, minContractMonths: 12,
      typicalInstallDays: 1, reason: "Matched",
    },
  ],
  held: [],
  additionsForDependency: [],
  monthlyTotalInr: 1697,
  oneTimeSetupInr: 0,
  maxContractMonths: 12,
  maxTypicalInstallDays: 2,
  ranking: {},
  notSelected: [],
};

const result = {
  profile: { cityTier: 2, employeeCount: 2, numSites: 1, hasGstin: false, gstinStatus: null, segment: "micro" },
  bundle,
  quote: quote(bundle),
  explanation: "",
  source: "template",
} as unknown as AdvisorResultPayload;

class FakeUtterance {
  text: string;
  lang = "";
  voice: unknown = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

function makeSynth(voiceLangs: string[]) {
  return {
    getVoices: vi.fn(() => voiceLangs.map((lang) => ({ lang, name: `voice-${lang}` }))),
    speak: vi.fn(),
    cancel: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
}

function SetLocale({ locale }: { locale: Locale }) {
  const { setLocale } = useLocale();
  useEffect(() => setLocale(locale), [locale, setLocale]);
  return null;
}

function renderQuote(locale: Locale = "en") {
  return render(
    <LocaleProvider>
      <SetLocale locale={locale} />
      <Step3Quote initialResult={result} onProceedToKyc={() => {}} onBack={() => {}} onHandoffClick={() => {}} />
    </LocaleProvider>,
  );
}

describe("Read-aloud receipt (Listen)", () => {
  let synth: ReturnType<typeof makeSynth>;

  beforeEach(() => {
    synth = makeSynth(["hi-IN", "en-IN"]);
    vi.stubGlobal("speechSynthesis", synth);
    vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("speaks the on-screen total and every item name in hi-IN in Hindi mode", () => {
    renderQuote("hi");
    const onScreenTotal = screen.getByTestId("monthly-total").textContent!;
    expect(onScreenTotal).toBe(
      new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(1697),
    );

    const button = screen.getByTestId("read-aloud-button");
    expect(button).toHaveTextContent("सुनें");
    fireEvent.click(button);

    expect(synth.speak).toHaveBeenCalledTimes(1);
    const spoken = synth.speak.mock.calls[0][0] as FakeUtterance;
    expect(spoken.lang).toBe("hi-IN");
    expect(spoken.text).toContain(onScreenTotal);
    for (const item of bundle.items) expect(spoken.text).toContain(item.productName);
    expect(spoken.text).toContain("प्रति माह");
  });

  it("uses en-IN in English mode and shows the privacy caption", () => {
    renderQuote("en");
    fireEvent.click(screen.getByRole("button", { name: "Read the monthly price and the items aloud" }));
    const spoken = synth.speak.mock.calls[0][0] as FakeUtterance;
    expect(spoken.lang).toBe("en-IN");
    expect(spoken.text).toBe("Your total is ₹1,697 per month. It includes: Winner Fibre, Business SIM Pack.");
    expect(screen.getByText("Spoken by your browser's speech service; we send nothing to our server.")).toBeInTheDocument();
  });

  it("a second tap stops speaking", () => {
    renderQuote("en");
    const button = screen.getByTestId("read-aloud-button");
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "true");
    const cancelsBefore = synth.cancel.mock.calls.length;
    fireEvent.click(button);
    expect(synth.cancel.mock.calls.length).toBe(cancelsBefore + 1);
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(button).toHaveAttribute("aria-pressed", "false");
  });

  it("stops speaking on unmount", () => {
    const { unmount } = renderQuote("en");
    fireEvent.click(screen.getByTestId("read-aloud-button"));
    const cancelsBefore = synth.cancel.mock.calls.length;
    act(() => unmount());
    expect(synth.cancel.mock.calls.length).toBe(cancelsBefore + 1);
  });

  it("is hidden when the browser has no voice for the language (pa with only hi/en voices)", () => {
    renderQuote("pa");
    expect(screen.queryByTestId("read-aloud-button")).not.toBeInTheDocument();
  });

  it("is absent when speechSynthesis is undefined", () => {
    vi.stubGlobal("speechSynthesis", undefined);
    renderQuote("en");
    expect(screen.getByTestId("monthly-total")).toBeInTheDocument();
    expect(screen.queryByTestId("read-aloud-button")).not.toBeInTheDocument();
  });
});
