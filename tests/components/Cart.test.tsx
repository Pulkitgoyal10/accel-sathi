import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, within, waitFor, cleanup } from "@testing-library/react";
import { toast } from "sonner";
import { CartScreen } from "@/components/cart/CartScreen";
import { useBundlePicks } from "@/components/products/useBundlePicks";
import { priceCart } from "@/domain/cart";
import { GUEST_FLOOR_PROFILE } from "@/domain/productPage";
import { applyEdit, EMPTY_CART, undoEdit, type CartEdit } from "@/lib/cartClient";
import { readBrowsePicks } from "@/lib/browsePick";
import { getCatalogue } from "@/server/data";
import { fakeCartApi, Providers } from "../helpers/cartFetch";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const catalogue = getCatalogue();
const money = (n: number) => `₹${new Intl.NumberFormat("en-IN").format(n)}`;
const popular = [{ productId: "P01", productName: "Biz Fibre 100", unit: "per site", unitPriceInr: 1099 }];
const renderCart = () =>
  render(
    <Providers>
      <CartScreen popular={popular} popularIsCounted={false} />
    </Providers>
  );

beforeEach(() => {
  push.mockClear();
  sessionStorage.clear();
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

function Probe() {
  const bundle = useBundlePicks(catalogue);
  return (
    <button type="button" aria-pressed={bundle.has("P04")} onClick={() => bundle.toggle("P04")}>
      add
    </button>
  );
}

describe("Add to bundle", () => {
  it("shows the change at once, then rolls it back and says so when the server refuses", async () => {
    const api = fakeCartApi();
    const error = vi.spyOn(toast, "error");
    render(
      <Providers>
        <Probe />
      </Providers>
    );
    await waitFor(() => expect(api.requests).toHaveLength(1));
    api.failWith = 503;
    let answer = () => {};
    api.hold = new Promise<void>((resolve) => (answer = resolve));
    const button = screen.getByRole("button", { name: "add" });
    fireEvent.click(button);
    // The server has not answered yet.
    await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "true"));
    expect(error).not.toHaveBeenCalled();
    answer();
    await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "false"));
    expect(error).toHaveBeenCalledWith("The cart could not be updated. Your change was undone.");
    expect(readBrowsePicks()).toEqual([]);
    expect(api.ids()).toEqual([]);
  });

  it("keeps a confirmed change, and sends only the operation and product ID", async () => {
    const api = fakeCartApi();
    const success = vi.spyOn(toast, "success");
    render(
      <Providers>
        <Probe />
      </Providers>
    );
    fireEvent.click(screen.getByRole("button", { name: "add" }));
    await waitFor(() => expect(success).toHaveBeenCalled());
    expect(api.requests.at(-1)).toEqual({ op: "add", productId: "P04" });
  });

  it("undoing one failed edit leaves the others alone, and puts a replaced product back where it was", () => {
    const edit = (productId: string, replaces?: string[]): CartEdit => ({ op: "add", productId, productName: productId, replaces });
    const before = { ...EMPTY_CART, items: ["P01", "P16"] };
    const swap = edit("P02", ["P01"]);
    const afterBoth = applyEdit(applyEdit(before, swap), edit("P23"));
    expect(afterBoth.items).toEqual(["P16", "P02", "P23"]);
    expect(undoEdit(afterBoth, before, swap).items).toEqual(["P01", "P16", "P23"]);
  });
});

describe("/cart", () => {
  it("shows each line, the dependency's reason, and the total quote() gives for these items", async () => {
    fakeCartApi({ start: ["P23"] });
    renderCart();
    const priced = priceCart(["P23"], GUEST_FLOOR_PROFILE, catalogue)!;
    expect(await screen.findAllByTestId("cart-line")).toHaveLength(2);
    expect(screen.getByTestId("dependency-note")).toHaveTextContent("Added because Cloud CCTV needs it");
    expect(within(screen.getByTestId("dependency-note")).getByRole("link", { name: "R_DEP" })).toHaveAttribute("href", "/trust#rule-R_DEP");
    expect(screen.getByTestId("cart-total")).toHaveTextContent(money(priced.quote.monthlyTotalInr));
    expect(screen.getByTestId("cart-saving")).toHaveTextContent(money(priced.quote.yearlyPlan.annualSavingsInr));
    expect(screen.getByTestId("cart-setup")).toHaveTextContent(money(priced.quote.oneTimeSetupInr));
  });

  it("the yearly toggle shows quote.yearlyPlan", async () => {
    fakeCartApi({ start: ["P04", "P23"] });
    renderCart();
    const plan = priceCart(["P04", "P23"], GUEST_FLOOR_PROFILE, catalogue)!.quote.yearlyPlan;
    fireEvent.click(await screen.findByTestId("billing-yearly"));
    expect(screen.getByTestId("cart-total")).toHaveTextContent(money(plan.annualTotalInr));
    expect(screen.getByTestId("cart-summary")).toHaveTextContent(money(plan.monthlyEquivalentInr));
    expect(screen.getByTestId("cart-summary")).toHaveTextContent("still to be confirmed");
  });

  it("an add-on says what it also adds before it is added", async () => {
    // AirFiber is not a base the failover accepts, so adding it drags one in.
    fakeCartApi({ start: ["P04"] });
    renderCart();
    const addons = await screen.findByTestId("cart-addons");
    const candidate = priceCart(["P04"], GUEST_FLOOR_PROFILE, catalogue)!.addons.find((a) => a.alsoAdds);
    expect(candidate).toBeDefined();
    expect(within(addons).getAllByTestId("addon-also-adds")[0]).toHaveTextContent(candidate!.alsoAdds!.productName);
  });

  it("an empty cart offers products to start with, and adding one prices it", async () => {
    fakeCartApi();
    renderCart();
    expect(await screen.findByTestId("cart-empty")).toHaveTextContent("Your cart is empty");
    expect(screen.getByTestId("cart-popular")).toHaveTextContent("Products to start with");
    fireEvent.click(within(screen.getByTestId("cart-popular")).getByRole("button", { name: /Add to bundle/ }));
    expect(await screen.findAllByTestId("cart-line")).toHaveLength(1);
  });

  it("Checkout takes the cart's products to the journey", async () => {
    fakeCartApi({ start: ["P04", "P23"] });
    renderCart();
    fireEvent.click(await screen.findByTestId("checkout-inline"));
    expect(readBrowsePicks().map((p) => p.productId)).toEqual(["P04", "P23"]);
    expect(push).toHaveBeenCalledWith("/journey");
  });

  it("a guest asking to save for later is offered sign-in, and the item stays in the cart", async () => {
    const api = fakeCartApi({ start: ["P04"] });
    renderCart();
    fireEvent.click(await screen.findByRole("button", { name: /Save for later/ }));
    expect(await screen.findByTestId("signin-sheet")).toBeInTheDocument();
    expect(api.requests.every((r) => r.op === "view")).toBe(true);
  });

  it("says so, with a retry, when the cart cannot be read", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    renderCart();
    expect(await screen.findByRole("alert", {}, { timeout: 4000 })).toHaveTextContent("Your cart could not be loaded");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
