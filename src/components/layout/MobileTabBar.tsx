"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, LayoutGrid, MessageCircle, ShoppingCart, UserRound } from "lucide-react";
import { useCart } from "@/components/cart/useCart";
import { Badge } from "@/components/ui/Badge";
import { Sheet, SheetContent } from "@/components/ui/Sheet";
import { useLocale } from "@/context/LocaleContext";
import { isActivePath } from "@/lib/navLinks";
import { useKeyboardOpen } from "./useKeyboardOpen";

const item =
  "relative flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold leading-tight";

/** Phones only (under 768 px). Steps aside while the on-screen keyboard is up. */
export function MobileTabBar() {
  const { t } = useLocale();
  const pathname = usePathname();
  const keyboardOpen = useKeyboardOpen();
  const [askOpen, setAskOpen] = useState(false);
  const count = useCart().items.length;

  useEffect(() => setAskOpen(false), [pathname]);

  const tone = (active: boolean) => (active ? "text-[#9B001D]" : "text-[var(--color-muted)]");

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
            <button type="button" className={`${item} ${tone(false)} w-full`} onClick={() => setAskOpen(true)}>
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
              <span className="max-w-full truncate">{t("tabbar.ask")}</span>
            </button>
          </li>
          <li>
            <Link
              href="/cart"
              aria-current={pathname === "/cart" ? "page" : undefined}
              className={`${item} ${tone(pathname === "/cart")}`}
              data-testid="tab-cart"
            >
              <ShoppingCart className="h-5 w-5" aria-hidden="true" />
              <span className="max-w-full truncate">{t("tabbar.cart")}</span>
              {count > 0 && (
                <Badge variant="count" className="absolute right-[18%] top-1" data-testid="cart-count">
                  {count}
                </Badge>
              )}
            </Link>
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

      <Sheet open={askOpen} onOpenChange={setAskOpen}>
        <SheetContent side="bottom" title={t("tabbar.ask")} closeLabel={t("tabbar.close")}>
          <p className="text-sm text-[var(--color-muted)]">{t("tabbar.askSoon")}</p>
        </SheetContent>
      </Sheet>
    </>
  );
}
