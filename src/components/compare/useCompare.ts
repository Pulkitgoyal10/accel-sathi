"use client";

import { useEffect, useState } from "react";
import { COMPARE_EVENT, MAX_COMPARE, readCompare, saveCompare, toggleCompare } from "@/lib/compare";

export function useCompare() {
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => setIds(readCompare());
    sync();
    window.addEventListener(COMPARE_EVENT, sync);
    return () => window.removeEventListener(COMPARE_EVENT, sync);
  }, []);

  const store = (next: string[]) => {
    setIds(next);
    saveCompare(next);
  };

  return {
    ids,
    has: (id: string) => ids.includes(id),
    blocked: (id: string) => !ids.includes(id) && ids.length >= MAX_COMPARE,
    toggle: (id: string) => store(toggleCompare(ids, id)),
    set: store,
    clear: () => store([]),
  };
}
