/** V8b: every section carries its label, and the simulated stream respects reduced motion. */
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within, fireEvent, cleanup } from "@testing-library/react";
import { SimulatedLive } from "@/components/impact/SimulatedLive";
import { DeploymentPanel } from "@/components/impact/DeploymentPanel";
import { ScenarioLab } from "@/components/impact/ScenarioLab";
import { LocaleProvider } from "@/context/LocaleContext";

const motion = vi.hoisted(() => ({ reduced: false }));
vi.mock("framer-motion", async (real) => ({ ...(await real<typeof import("framer-motion")>()), useReducedMotion: () => motion.reduced }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  motion.reduced = false;
});

describe("/impact sections", () => {
  it("labels the three sections: Simulated, Demo data + live, Model", () => {
    vi.stubGlobal("fetch", () => new Promise(() => undefined));
    render(
      <LocaleProvider>
        <SimulatedLive />
        <DeploymentPanel />
        <ScenarioLab />
      </LocaleProvider>
    );
    expect(within(screen.getByTestId("impact-simulated")).getAllByText("Simulated").length).toBeGreaterThan(0);
    expect(within(screen.getByTestId("impact-deployment")).getByText("Demo data + live")).toBeTruthy();
    expect(within(screen.getByTestId("impact-lab")).getByText("Model")).toBeTruthy();
    expect(screen.getByTestId("impact-simulated").textContent).toContain("Simulated (seed");
    expect(screen.getByTestId("impact-lab").textContent).toContain("Source: model on aggregates.json");
  });

  it("does not tick by itself with reduced motion", () => {
    vi.useFakeTimers();
    motion.reduced = true;
    render(<SimulatedLive />, { wrapper: LocaleProvider });
    const before = screen.getByTestId("sim-leads").dataset.value;
    vi.advanceTimersByTime(10_000);
    expect(screen.getByTestId("sim-leads").dataset.value).toBe(before);
    expect(screen.getByTestId("sim-toggle").textContent).toContain("Play");
  });

  it("shows the preset customers 436, 473 and 580", () => {
    motion.reduced = true;
    render(<ScenarioLab />, { wrapper: LocaleProvider });
    for (const [preset, customers] of [["Conservative", "436"], ["Base", "473"], ["Stretch", "580"]]) {
      fireEvent.click(screen.getByTestId(`preset-${preset}`));
      expect(screen.getByTestId("lab-customers").dataset.value).toBe(customers);
    }
  });
});
