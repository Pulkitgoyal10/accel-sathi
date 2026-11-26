import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { LocaleProvider } from "@/context/LocaleContext";
import { MobileTabBar } from "@/components/layout/MobileTabBar";
import { opensKeyboard } from "@/components/layout/useKeyboardOpen";
import { isActivePath, NAV_LINKS } from "@/lib/navLinks";
import { translations } from "@/lib/i18n";
import { JOURNEY_STATE_KEY, readBrowsePicks, saveBrowsePicks } from "@/lib/browsePick";

const push = vi.fn();
let path = "/products";
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => path }));

const renderBar = () =>
  render(
    <LocaleProvider>
      <MobileTabBar />
      <input type="search" aria-label="field" />
      <input type="checkbox" aria-label="box" />
    </LocaleProvider>
  );

beforeEach(() => {
  sessionStorage.clear();
  push.mockClear();
  path = "/products";
});

describe("navigation", () => {
  it("lists the header pages in order, each with a label in 3 languages", () => {
    expect(NAV_LINKS.map((l) => l.href)).toEqual(["/products", "/journey", "/whatsapp", "/impact", "/console", "/trust"]);
    for (const { key } of NAV_LINKS) for (const l of ["en", "hi", "pa"] as const) expect(translations[l][key], `${l} ${key}`).toBeTruthy();
  });

  it("product pages and compare count as Products", () => {
    for (const p of ["/products", "/products/P04", "/compare"]) expect(isActivePath(p, "/products")).toBe(true);
    expect(isActivePath("/journey", "/products")).toBe(false);
  });
});

describe("phone tab bar", () => {
  it("has the five tabs", () => {
    renderBar();
    const bar = screen.getByTestId("tabbar");
    expect([...bar.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["Home", "Products", "Ask Sathi", "Cart", "Account"]);
  });

  it("steps aside while a text field has focus, but not for a checkbox", async () => {
    renderBar();
    const bar = screen.getByTestId("tabbar");
    act(() => screen.getByRole("searchbox").focus());
    expect(bar).toHaveAttribute("data-hidden", "true");
    await act(async () => {
      screen.getByRole("searchbox").blur();
      await new Promise((r) => setTimeout(r, 5));
    });
    expect(bar).toHaveAttribute("data-hidden", "false");
    act(() => screen.getByRole("checkbox").focus());
    expect(bar).toHaveAttribute("data-hidden", "false");
  });

  it("knows which elements bring up a keyboard", () => {
    const make = (html: string) => {
      const d = document.createElement("div");
      d.innerHTML = html;
      return d.firstElementChild;
    };
    for (const yes of ['<input>', '<input type="tel">', '<input type="email">', "<textarea></textarea>"]) {
      expect(opensKeyboard(make(yes)), yes).toBe(true);
    }
    for (const no of ['<input type="checkbox">', '<input type="range">', '<input readonly>', "<button></button>", "<select></select>"]) {
      expect(opensKeyboard(make(no)), no).toBe(false);
    }
  });

  it("shows the bundle count, removes items and goes to the price", () => {
    sessionStorage.setItem(JOURNEY_STATE_KEY, "{}");
    renderBar();
    expect(screen.queryByTestId("cart-count")).toBeNull();
    act(() =>
      saveBrowsePicks([
        { productId: "P23", productName: "Cloud CCTV" },
        { productId: "P19", productName: "Cloud POS & Billing" },
      ])
    );
    expect(screen.getByTestId("cart-count")).toHaveTextContent("2");
    fireEvent.click(screen.getByTestId("tab-cart"));
    fireEvent.click(screen.getByRole("button", { name: "Remove Cloud CCTV" }));
    expect(readBrowsePicks().map((p) => p.productId)).toEqual(["P19"]);
    fireEvent.click(screen.getByRole("button", { name: "Get my price (1 added)" }));
    expect(sessionStorage.getItem(JOURNEY_STATE_KEY)).toBeNull();
    expect(push).toHaveBeenCalledWith("/journey");
  });

  it("Ask Sathi and Account say they are coming soon", () => {
    renderBar();
    fireEvent.click(screen.getByRole("button", { name: "Ask Sathi" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("coming soon");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Your account page is coming soon");
  });
});
