"use client";

import { useEffect } from "react";
import { BreakItPanel } from "@/components/breakit/BreakItPanel";

/** /break-it (R7): "Try to break it", the live attack panel. See src/lib/breakIt.ts. */
export default function BreakItPage() {
  useEffect(() => {
    document.title = "Try to break it · Accel Sathi";
  }, []);
  return <BreakItPanel />;
}
