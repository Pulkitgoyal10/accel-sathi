/** The site's pages, in header order. Also the "Pages" group of the search palette. */
export const NAV_LINKS = [
  { key: "header.nav.products", href: "/products" },
  { key: "header.nav.journey", href: "/journey" },
  { key: "header.nav.whatsapp", href: "/whatsapp" },
  { key: "header.nav.impact", href: "/impact" },
  { key: "header.nav.console", href: "/console" },
  { key: "header.nav.trust", href: "/trust" },
] as const;

/** Product detail and compare pages count as "Products". */
export function isActivePath(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/products") return pathname === "/products" || pathname.startsWith("/products/") || pathname === "/compare";
  return pathname === href;
}
