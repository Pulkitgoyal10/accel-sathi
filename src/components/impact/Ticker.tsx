"use client";

import React, { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";

export const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
export const num = (n: number) => Math.round(n).toLocaleString("en-IN");

/** A number that counts to its new value. With reduced motion it just changes. */
export function Ticker({ value, format = num, testId }: { value: number; format?: (n: number) => string; testId?: string }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    if (reduced) {
      from.current = value;
      setShown(value);
      return;
    }
    const controls = animate(from.current, value, {
      duration: 0.5,
      onUpdate: (v) => {
        from.current = v;
        setShown(v);
      },
    });
    return () => controls.stop();
  }, [value, reduced]);

  return (
    <span className="tabular-nums" data-testid={testId} data-value={value}>
      {format(shown)}
    </span>
  );
}
