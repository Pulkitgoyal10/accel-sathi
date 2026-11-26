"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { House, LayoutGrid, MessageCircle, ShoppingCart, Trash2, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Sheet, SheetContent } from "@/components/ui/Sheet";
import { useLocale } from "@/context/LocaleContext";
import { PICKS_EVENT, readBrowsePicks, saveBrowsePicks, type BrowsePick } from "@/lib/browsePick";
import { beginPriceJourney } from "@/lib/journeyStorage";
import { isActivePath } from "@/lib/navLinks";
import { useKeyboardOpen } from "./useKeyboardOpen";

type Panel = "ask" | "cart" | null;

const item =
  "relative flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold leading-tight";

/** Phones only (under 768 px). Steps aside while the on-screen keyboard is up. */
export function MobileTabBar() {
  const { t } = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const keyboardOpen = useKeyboardOpen();
  const [panel, setPanel] = useState<Panel>(null);
  const [picks, setPicks] = useState<BrowsePick[]>([]);

  useEffect(() => {
    const sync = () => setPicks(readBrowsePicks());
    sync();
    window.addEventListener(PICKS_EVENT, sync);
    return () => window.removeEventListener(PICKS_EVENT, sync);
  }, [pathname, panel]);

  useEffect(() => setPanel(null), [pathname]);

  const tone = (active: boolean) => (active ? "text-[#9B001D]" : "text-[var(--color-muted)]");

  function getPrice() {
    beginPriceJourney(picks);
    setPanel(null);
    // Already on the journey: a full load makes it start again with the new picks.
    if (pathname === "/journey") window.location.assign("/journey");
    else router.push("/journey");
  }

  return (
    <>
      <nav
        id="mobile-tabbar"
        data-testid="tabbar"
        data-hidden={keyboardOpen}
        aria-label={t("tabbar.label")}
        className={`fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-border)] bg-white pb-[env(safe-area-inset-bottom)] md:hidden ${keyboardOpen ? "hidden" : ""}`}
      >
        <ul className="grid grid-cols-5">
          <li>
            <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={`${item} ${tone(pathname === "/")}`}>
              <House className="h-5 w-5" aria-hidden="true" />
              <span className="max-w-full truncate">{t("tabbar.home")}</span>
            </Link>
          </li>
          <li>
            <Link
              href="/products"
              aria-current={isActivePath(pathname, "/products") ? "page" : undefined}
              className={`${item} ${tone(isActivePath(pathname, "/products"))}`}
            >
              <LayoutGrid className="h-5 w-5" aria-hidden="true" />
              <span className="max-w-full truncate">{t("tabbar.products")}</span>
            </Link>
          </li>
          <li>
            {/* Wired to the Ask Sathi agent in V6c. */}
            <button type="button" className={`${item} ${tone(false)} w-full`} onClick={() => setPanel("ask")}>
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
              <span className="max-w-full truncate">{t("tabbar.ask")}</span>
            </button>
          </li>
          <li>
            <button type="button" className={`${item} ${tone(false)} w-full`} onClick={() => setPanel("cart")} data-testid="tab-cart">
              <ShoppingCart className="h-5 w-5" aria-hidden="true" />
              <span className="max-w-full truncate">{t("tabbar.cart")}</span>
              {picks.length > 0 && (
                <Badge variant="count" className="absolute right-[18%] top-1" data-testid="cart-count">
                  {picks.length}
                </Badge>
              )}
            </button>
          </li>
          <li>
            <Link
              href="/account"
              aria-current={pathname.startsWith("/account") ? "page" : undefined}
              className={`${item} ${tone(pathname.startsWith("/account"))}`}
            >
              <UserRound className="h-5 w-5" aria-hidden="true" />
              <span className="max-w-full truncate">{t("tabbar.account")}</span>
            </Link>
          </li>
        </ul>
      </nav>

      <Sheet open={panel !== null} onOpenChange={(open) => !open && setPanel(null)}>
        {panel === "cart" ? (
          <SheetContent side="bottom" title={t("tabbar.cartTitle")} closeLabel={t("tabbar.close")}>
            {picks.length === 0 ? (
              <>
                <p className="text-sm text-[var(--color-muted)]">{t("tabbar.cartEmpty")}</p>
                <Button asChild variant="outline" className="min-h-[44px] text-sm">
                  <Link href="/products" onClick={() => setPanel(null)}>
                    {t("tabbar.browse")}
                  </Link>
                </Button>
              </>
            ) : (
              <>
                <ul className="divide-y divide-[var(--color-border)]">
                  {picks.map((p) => (
                    <li key={p.productId} className="flex items-center justify-between gap-2">
                      <Link href={`/products/${p.productId}`} onClick={() => setPanel(null)} className="flex min-h-[44px] items-center text-sm font-semibold">
                        {p.productName}
                      </Link>
                      <button
                        type="button"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--color-muted)]"
                        aria-label={t("tabbar.remove", { name: p.productName })}
                        onClick={() => saveBrowsePicks(picks.filter((x) => x.productId !== p.productId))}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-[var(--color-muted)]">{t("tabbar.cartNote")}</p>
                <Button type="button" size="lg" className="text-base" onClick={getPrice}>
                  {t("products.getPrice", { n: picks.length })}
                </Button>
              </>
            )}
          </SheetContent>
        ) : (
          <SheetContent side="bottom" title={t("tabbar.ask")} closeLabel={t("tabbar.close")}>
            <p className="text-sm text-[var(--color-muted)]">{t("tabbar.askSoon")}</p>
          </SheetContent>
        )}
      </Sheet>
    </>
  );
}
