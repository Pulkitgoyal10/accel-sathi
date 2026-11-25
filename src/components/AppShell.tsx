"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { LanguageSwitch } from "@/components/ui/LanguageSwitch";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { DemoMenu } from "@/components/demo/DemoMenu";
import { JourneyBackButton, JourneyOverflowMenu } from "@/components/journey/JourneyHeaderControls";
import { useLocale } from "@/context/LocaleContext";
import { cn } from "@/lib/utils";
import type { TranslationKey } from "@/lib/i18n";

const NAV_LINKS: { key: TranslationKey; href: string }[] = [
  { key: "nav.journey",  href: "/journey"  },
  { key: "nav.whatsapp", href: "/whatsapp" },
  { key: "nav.impact",   href: "/impact"   },
  { key: "nav.console",  href: "/console"  },
  { key: "nav.trust",    href: "/trust"    },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t } = useLocale();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="flex flex-col min-h-[100dvh]">
      {/* Demo Banner */}
      <DemoBanner />

      {/* Top bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-[var(--color-border)] shadow-sm">
        <div className="container flex h-14 items-center justify-between gap-4">
          {/* Journey only: back arrow at the left of the logo row */}
          <div className="flex items-center gap-1 shrink-0">
            <JourneyBackButton />
            {/* Logo */}
            <Link href="/" className="flex items-center gap-2 font-bold text-lg text-[var(--color-ink)] shrink-0">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] bg-[var(--color-brand)] text-white text-xs font-black">AS</span>
              <span>Accel Sathi</span>
            </Link>
          </div>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            {NAV_LINKS.map(({ key, href }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-sm font-medium transition-colors",
                  pathname === href
                    ? "bg-[var(--color-brand-tint)] text-[#9B001D] font-bold"
                    : "text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-bg)]"
                )}
              >
                {t(key)}
              </Link>
            ))}
          </nav>

          {/* Right: lang switch + mobile menu */}
          <div className="flex items-center gap-2">
            <LanguageSwitch className="hidden sm:flex" />
            <JourneyOverflowMenu />
            <button
              className="md:hidden inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-bg)] transition-colors"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile drawer */}
        {menuOpen && (
          <div className="md:hidden border-t border-[var(--color-border)] bg-white px-4 pb-4 pt-2">
            <LanguageSwitch className="mb-3 w-full justify-center" />
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {NAV_LINKS.map(({ key, href }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    "flex items-center px-4 py-3 rounded-xl text-sm font-medium transition-colors min-h-[44px]",
                    pathname === href
                      ? "bg-[var(--color-brand-tint)] text-[#9B001D] font-bold"
                      : "text-[var(--color-ink)] hover:bg-[var(--color-bg)]"
                  )}
                >
                  {t(key)}
                </Link>
              ))}
            </nav>
          </div>
        )}
      </header>

      {/* Main content */}
      <main className="flex-1">{children}</main>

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
    </div>
  );
}
