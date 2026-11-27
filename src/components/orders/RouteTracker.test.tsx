import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PROGRESS_STEPS, ROUTE_STAGES, routeFraction, routeStage } from "@/domain/progress";
import { LocaleProvider } from "@/context/LocaleContext";
import { RouteTracker } from "./RouteTracker";

describe("order route tracker", () => {
  it("takes its stage from the order status, one stage per simulated step", () => {
    expect(["PAID", "CONFIRMED", "INSTALLING", "LIVE"].map(routeStage)).toEqual([0, 1, 2, 3]);
    for (const step of PROGRESS_STEPS) {
      expect(routeStage(step.to)).toBe(routeStage(step.from)! + 1);
      expect(ROUTE_STAGES[routeStage(step.to)!]).toBe(step.stageId);
    }
    expect(routeStage("PENDING")).toBeNull();
    expect(routeStage("CANCELLED")).toBeNull();
    expect([0, 3, -1, 9].map(routeFraction)).toEqual([0, 1, 0, 1]);
  });

  it("is a 2D drawing that works without WebGL, with the van at the current stage", () => {
    const { container } = render(
      <LocaleProvider>
        <RouteTracker stage={2} times={["a", "b", "27 Nov"]} />
      </LocaleProvider>
    );
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("2");
    expect((screen.getByTestId("route-van") as HTMLElement).style.left).toMatch(/^66\.6/);
    expect(container.querySelector("canvas")).toBeNull();
    expect(screen.getByTestId("route-tracker").textContent).toContain("27 Nov");
    expect(screen.getByTestId("route-tracker").textContent).toContain("Simulated clock");
  });
});
