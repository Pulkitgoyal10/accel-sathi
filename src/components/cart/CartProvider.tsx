"use client";

import React, { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { ACCOUNT_EVENT } from "@/lib/accountClient";
import { CART_KEY } from "./useCart";

/** The browser's cart cache and its toasts. Signing in or out means a different cart. */
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient());

  useEffect(() => {
    const reload = () => void client.resetQueries({ queryKey: CART_KEY });
    window.addEventListener(ACCOUNT_EVENT, reload);
    return () => window.removeEventListener(ACCOUNT_EVENT, reload);
  }, [client]);

  return (
    <QueryClientProvider client={client}>
      {children}
      {/* At the top, clear of the tab bar and the bars that sit above it. */}
      <Toaster position="top-center" richColors duration={2500} offset={72} mobileOffset={64} />
    </QueryClientProvider>
  );
}
