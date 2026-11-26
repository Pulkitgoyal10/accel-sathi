"use client";

import { useCallback, useEffect, useState } from "react";
import { ACCOUNT_EVENT, fetchMe, fetchOverview } from "@/lib/accountClient";
import type { Overview } from "@/lib/accountContract";

export type AccountState =
  | { status: "loading" }
  | { status: "signed_out"; otpMode: "demo" | "live" }
  | { status: "ready"; overview: Overview }
  | { status: "error" };

/** The account's data, reloaded after any sign-in or sign-out in this tab. */
export function useAccountOverview() {
  const [state, setState] = useState<AccountState>({ status: "loading" });

  const load = useCallback(async () => {
    const result = await fetchOverview();
    if (result.status === "ready") return setState(result);
    if (result.status === "signed_out") {
      const me = await fetchMe();
      return setState(me ? { status: "signed_out", otpMode: me.otpMode } : { status: "error" });
    }
    setState({ status: "error" });
  }, []);

  useEffect(() => {
    void load();
    window.addEventListener(ACCOUNT_EVENT, load);
    return () => window.removeEventListener(ACCOUNT_EVENT, load);
  }, [load]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    void load();
  }, [load]);

  return { state, setState, retry };
}
