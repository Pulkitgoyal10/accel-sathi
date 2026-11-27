"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { DemoMenu } from "@/components/demo/DemoMenu";
import { AskSathi } from "@/components/ask/AskSathi";
import { MobileTabBar } from "@/components/layout/MobileTabBar";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { AnalyticsBanner } from "@/components/AnalyticsBanner";

export function AppShell({ children }: { children: React.ReactNode }) {
  // The WhatsApp page is a full-screen chat mock-up; a tab bar would cover its message box.
  const showTabBar = usePathname() !== "/whatsapp";

  return (
    <div className="flex flex-col min-h-[100dvh] pb-[var(--tabbar-h)]">
      {/* Demo Banner */}
      <DemoBanner />

      <SiteHeader />

      {/* Main content */}
      <main className="flex-1">
        <AnalyticsBanner />
        {children}
      </main>

      {/* Demo Controls (Active via ?demo=1) */}
      <DemoMenu />

      {/* Footer */}
      <footer className="border-t border-[var(--color-border)] bg-white mt-auto">
        <div className="container py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--color-muted)]">
          <div className="flex items-center gap-3">
            <span>© 2026 Accel Sathi · Hackathon Demo</span>
            <span>·</span>
            <Link
              href="/prototype"
              className="font-semibold text-[var(--color-brand)] hover:underline flex items-center gap-1"
            >
              <span>📱 Prototype QR</span>
            </Link>
          </div>
          <span className="text-center">
            Demo with synthetic data. Please do not type real personal or business details.
          </span>
        </div>
      </footer>

      {showTabBar && <MobileTabBar />}

      <AskSathi />
    </div>
  );
}
