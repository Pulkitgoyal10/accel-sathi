"use client";

import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "./useReducedMotion";
import { DURATION } from "./tokens";

interface NumberTickerProps {
  value: number;
  decimals?: number;
  suffix?: string;
}

export const formatTick = (n: number, decimals: number) =>
  n.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/**
 * Counts up once, when it first comes into view. The real number is in the server HTML and is what
 * screen readers get; visitors who ask for less motion see it from the start.
 */
export function NumberTicker({ value, decimals = 0, suffix = "" }: NumberTickerProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
      setShown(value);
      return;
    }
    let frame = 0;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      let start: number | undefined;
      const step = (now: number) => {
        start ??= now;
        const p = Math.min(1, (now - start) / DURATION.ticker);
        setShown(p === 1 ? value : value * (1 - (1 - p) ** 3));
        if (p < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);

  return (
    <span ref={ref} className="tabular-nums">
      <span aria-hidden="true">
        {formatTick(shown, decimals)}
        {suffix}
      </span>
      <span className="sr-only">
        {formatTick(value, decimals)}
        {suffix}
      </span>
    </span>
  );
}
