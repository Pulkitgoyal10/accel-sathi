import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { ProductsExplorer } from "@/components/products/ProductsExplorer";
import { getCatalogue } from "@/server/data";
import { splitByGstin } from "@/domain/browse";
import { getProductMidPrice } from "@/domain/catalogue";
import { catalogueOnlyExtras } from "@/server/productListing";
import { BROWSE_PICK_KEY, JOURNEY_STATE_KEY, readBrowsePicks } from "@/lib/browsePick";
import { fakeCartApi, Providers } from "../helpers/cartFetch";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));

const catalogue = getCatalogue();
const split = splitByGstin(catalogue);

function renderPage(props: Partial<React.ComponentProps<typeof ProductsExplorer>> = {}) {
  return render(
    <Providers>
      <ProductsExplorer
        products={catalogue}
        extras={catalogueOnlyExtras(catalogue)}
        contentFailed={false}
        todayCounts={{}}
        popularity={{}}
        {...props}
      />
    </Providers>
  );
}
const cards = () => screen.queryAllByTestId("product-card");
const cardIds = () => cards().map((c) => c.getAttribute("data-product-id"));
const card = (id: string) => within(cards().find((c) => c.getAttribute("data-product-id") === id)!);

describe("ProductsExplorer", () => {
  beforeEach(() => {
    push.mockClear();
    sessionStorage.clear();
    fakeCartApi();
  });

  it("a guest sees only products that need no GSTIN, with a computed count", () => {
    renderPage();
    expect(cardIds().sort()).toEqual(split.available.map((p) => p.productId).sort());
    expect(screen.getByTestId("products-count")).toHaveTextContent(`${split.available.length} of ${split.total} products`);
    expect(screen.getByTestId("filter-nogstin")).toHaveAttribute("aria-pressed", "true");
  });

  it("turning the filter off reveals the rest, each with R_GSTIN's reason", () => {
    renderPage();
    fireEvent.click(screen.getByTestId("filter-nogstin"));
    expect(cards()).toHaveLength(split.total);
    for (const p of split.needGstin) expect(card(p.productId).getByText(`R_GSTIN: ${p.gstinReason}`)).toBeInTheDocument();
  });

  it("prices on the cards are the catalogue mid price in en-IN format", () => {
    renderPage();
    const first = catalogue.find((p) => p.productId === cardIds()[0])!;
    expect(card(first.productId).getByTestId("product-price")).toHaveTextContent(
      `₹${new Intl.NumberFormat("en-IN").format(getProductMidPrice(first))}`
    );
  });

  it("a saved profile with an active GSTIN starts with the filter off, but ?nogstin=1 wins", () => {
    sessionStorage.setItem(
      JOURNEY_STATE_KEY,
      JSON.stringify({
        advisorResult: {
          profile: { segment: "prof", cityTier: 1, employeeCount: 20, numSites: 2, hasGstin: true, gstinStatus: "Active" },
        },
      })
    );
    const view = renderPage();
    expect(screen.getByTestId("filter-nogstin")).toHaveAttribute("aria-pressed", "false");
    view.unmount();
    renderPage({ noGstinParam: "1" });
    expect(screen.getByTestId("filter-nogstin")).toHaveAttribute("aria-pressed", "true");
  });

  it("shows today's order count only when it is above zero", () => {
    renderPage({ todayCounts: { [split.available[0].productId]: 3 } });
    expect(screen.getAllByTestId("orders-today")).toHaveLength(1);
    expect(card(split.available[0].productId).getByTestId("orders-today")).toHaveTextContent("Orders today with this: 3");
  });

  it("adding keeps the journey; 'Get my price' stores the picks, resets the journey and goes there", async () => {
    sessionStorage.setItem(JOURNEY_STATE_KEY, JSON.stringify({ currentStep: 4 }));
    renderPage();
    const chosen = [catalogue.find((p) => p.slot === "cctv")!, catalogue.find((p) => p.slot === "pos")!];
    for (const p of chosen) fireEvent.click(card(p.productId).getByRole("button", { name: /Add to bundle/ }));

    await waitFor(() => expect(readBrowsePicks()).toHaveLength(2));
    expect(sessionStorage.getItem(JOURNEY_STATE_KEY)).not.toBeNull();
    expect(readBrowsePicks()).toEqual(chosen.map((p) => ({ productId: p.productId, productName: p.productName })));

    fireEvent.click(screen.getByRole("button", { name: "Get my price (2 added)" }));
    expect(sessionStorage.getItem(JOURNEY_STATE_KEY)).toBeNull();
    expect(sessionStorage.getItem(BROWSE_PICK_KEY)).not.toBeNull();
    expect(push).toHaveBeenCalledWith("/journey");
  });

  it("allows at most 3 products to be ticked for compare", () => {
    renderPage();
    const boxes = () => screen.getAllByRole("checkbox") as HTMLInputElement[];
    for (let i = 0; i < 3; i++) fireEvent.click(boxes()[i]);
    expect(boxes()[3]).toBeDisabled();
    expect(boxes()[0]).not.toBeDisabled();
    expect(screen.getByTestId("bundle-bar")).toHaveTextContent("3 of 3 selected to compare");
  });

  it("searching narrows the list; no match shows suggestions that work", () => {
    renderPage();
    const box = screen.getByRole("searchbox");
    fireEvent.change(box, { target: { value: "zzqxv" } });
    expect(cards()).toHaveLength(0);
    fireEvent.click(within(screen.getByTestId("products-empty")).getByRole("button", { name: "camera" }));
    expect(cardIds()[0]).toBe(catalogue.find((p) => p.slot === "cctv")!.productId);
  });

  it("says so when the content store fails, and still lists the products", () => {
    renderPage({ contentFailed: true });
    expect(screen.getByRole("alert")).toHaveTextContent("could not be loaded");
    expect(cards()).toHaveLength(split.available.length);
  });
});
