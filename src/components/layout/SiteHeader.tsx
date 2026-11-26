"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Menu, Search, ShoppingCart, UserRound, X } from "lucide-react";
import { useCart } from "@/components/cart/useCart";
import { Badge } from "@/components/ui/Badge";
import { LanguageSwitch } from "@/components/ui/LanguageSwitch";
import { JourneyBackButton, JourneyOverflowMenu } from "@/components/journey/JourneyHeaderControls";
import { useLocale } from "@/context/LocaleContext";
import { NAV_LINKS, isActivePath } from "@/lib/navLinks";
import { cn } from "@/lib/utils";

// Loaded the first time it is opened.
const CommandPalette = dynamic(() => import("@/components/search/CommandPalette").then((m) => m.CommandPalette), { ssr: false });

const iconButton =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--color-muted)] transition-colors hover:bg-[var(--color-bg)]";

/**
 * One header for every width. From 1280 px the six links sit in the bar; below that they live in
 * the menu. The language switch joins the bar from 768 px, bell and account from 640 px.
 */
export function SiteHeader() {
  const { t } = useLocale();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchUsed, setSearchUsed] = useState(false);
  const onJourney = pathname === "/journey";
  const cartCount = useCart().items.length;

  const openSearch = () => {
    setSearchUsed(true);
    setSearchOpen(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchUsed(true);
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  const soon = (label: string) => `${label} (${t("header.comingSoon")})`;

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--color-border)] bg-white shadow-sm" data-testid="site-header">
      <div className="mx-auto flex h-14 w-full max-w-[1400px] items-center justify-between gap-1 px-3 sm:gap-2 sm:px-6">
        <div className="flex shrink-0 items-center gap-1">
          {/* Journey only: back arrow at the left of the logo row */}
          <JourneyBackButton />
          <Link href="/" className="flex min-h-[44px] shrink-0 items-center gap-2 text-lg font-bold text-[var(--color-ink)]">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] bg-[var(--color-brand)] text-xs font-black text-white">AS</span>
            {/* The journey adds two more buttons, so very narrow phones keep just the mark there. */}
            <span className={cn("whitespace-nowrap", onJourney && "max-[399px]:sr-only")}>Accel Sathi</span>
          </Link>
        </div>

        <nav className="hidden min-w-0 items-center xl:flex" aria-label="Main navigation">
          {NAV_LINKS.map(({ key, href }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActivePath(pathname, href) ? "page" : undefined}
              className={cn(
                "inline-flex min-h-[44px] items-center whitespace-nowrap rounded-lg px-2.5 text-sm font-medium transition-colors",
                isActivePath(pathname, href)
                  ? "bg-[var(--color-brand-tint)] font-bold text-[#9B001D]"
                  : "text-[var(--color-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-ink)]"
              )}
            >
              {t(key)}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <button type="button" className={iconButton} onClick={openSearch} aria-label={t("header.search")} aria-keyshortcuts="Control+K" data-testid="open-search">
            <Search className="h-5 w-5" aria-hidden="true" />
          </button>
          <LanguageSwitch className="hidden md:flex" />
          {/* Placeholder: notifications arrive in V5b. */}
          <button type="button" disabled className={cn(iconButton, "hidden opacity-50 sm:inline-flex")} aria-label={soon(t("header.notifications"))} title={soon(t("header.notifications"))} data-testid="header-bell">
            <Bell className="h-5 w-5" aria-hidden="true" />
          </button>
          {/* Phones have the Cart tab instead. */}
          <Link
            href="/cart"
            className={cn(iconButton, "relative hidden md:inline-flex")}
            aria-label={cartCount > 0 ? t("header.cartCount", { n: cartCount }) : t("header.cart")}
            title={t("header.cart")}
            aria-current={pathname === "/cart" ? "page" : undefined}
            data-testid="header-cart"
          >
            <ShoppingCart className="h-5 w-5" aria-hidden="true" />
            {cartCount > 0 && (
              <Badge variant="count" className="absolute right-0 top-0.5" data-testid="header-cart-count" aria-hidden="true">
                {cartCount}
              </Badge>
            )}
          </Link>
          <Link
            href="/account"
            className={cn(iconButton, "hidden sm:inline-flex")}
            aria-label={t("header.account")}
            title={t("header.account")}
            aria-current={pathname?.startsWith("/account") ? "page" : undefined}
            data-testid="header-account"
          >
            <UserRound className="h-5 w-5" aria-hidden="true" />
          </Link>
          <JourneyOverflowMenu />

          <button
            type="button"
            className={cn(iconButton, "xl:hidden")}
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="site-menu"
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </div>
      {/* The overflow menu below 1280 px. Not modal: after picking a language the page stays usable. */}
      {menuOpen && (
        <div id="site-menu" className="max-h-[calc(100dvh-8rem)] overflow-y-auto border-t border-[var(--color-border)] bg-white px-4 pb-4 pt-2 xl:hidden">
          <LanguageSwitch className="mb-3 w-full justify-center md:hidden" />
          <nav className="mx-auto flex max-w-lg flex-col gap-1" aria-label="Mobile navigation">
            {NAV_LINKS.map(({ key, href }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                aria-current={isActivePath(pathname, href) ? "page" : undefined}
                className={cn(
                  "flex min-h-[44px] items-center rounded-xl px-4 py-3 text-sm font-medium",
                  isActivePath(pathname, href)
                    ? "bg-[var(--color-brand-tint)] font-bold text-[#9B001D]"
                    : "text-[var(--color-ink)] hover:bg-[var(--color-bg)]"
                )}
              >
                {t(key)}
              </Link>
            ))}
          </nav>
          <p className="px-4 pt-2 text-xs text-[var(--color-muted)] sm:hidden">{soon(t("header.notifications"))}</p>
        </div>
      )}
      {searchUsed && <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />}
    </header>
  );
}
