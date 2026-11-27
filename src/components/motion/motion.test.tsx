import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import { NumberTicker, formatTick } from "./NumberTicker";
import { DURATION } from "./tokens";

describe("motion system", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the durations in the range the design asks for", () => {
    expect(DURATION.fast).toBe(150);
    expect(DURATION.base).toBe(200);
    expect(DURATION.sheet).toBe(300);
  });

  it("shows the final number at once when less motion is asked for", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    const { container } = render(<NumberTicker value={1485} />);
    expect(container.querySelector("[aria-hidden]")!.textContent).toBe("1,485");
  });

  it("always gives screen readers the real number, in en-IN grouping", () => {
    render(<NumberTicker value={500000} suffix="%" />);
    expect(screen.getAllByText("5,00,000%").length).toBeGreaterThan(0);
    expect(formatTick(7.36, 2)).toBe("7.36");
  });

  it("switches every CSS animation off for reduced motion", () => {
    const css = fs.readFileSync("src/app/globals.css", "utf8");
    expect(css).toMatch(/prefers-reduced-motion: reduce\)[\s\S]*animation-duration: 0\.01ms !important/);
    expect(css).toMatch(/animation-delay: 0ms !important/);
  });
});
