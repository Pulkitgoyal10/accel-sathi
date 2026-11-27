import React from "react";
import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import { ProductDetail } from "@/components/products/ProductDetail";
import { getCatalogue } from "@/server/data";
import { getProductMidPrice } from "@/domain/catalogue";
import { fallbackImages, type DetailContent } from "@/lib/productDetail";
import { JOURNEY_STATE_KEY, readBrowsePicks } from "@/lib/browsePick";
import { fakeCartApi, Providers } from "../helpers/cartFetch";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));

const catalogue = getCatalogue();
const gstinProduct = catalogue.find((p) => p.requiresGstin)!;
const openProduct = catalogue.find((p) => !p.requiresGstin && p.minEmployees <= 1 && p.availableCityTiers.length > 1)!;
const money = (n: number) => `₹${new Intl.NumberFormat("en-IN").format(n)}`;

// jsdom has none of the browser APIs the carousel asks about.
beforeAll(() => {
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("ResizeObserver", Observer);
});

const contentFor = (name: string): DetailContent => ({
  headline: `${name} headline`,
  highlights: ["First highlight", "Second highlight"],
  description: "A description.",
  faqs: [{ q: "Question one?", a: "Answer one." }],
  specs: [{ label: "Speed", value: "100 Mbps" }],
  images: fallbackImages({ productId: "P01", productName: name }),
  reviews: [
    { author: "Owner, bakery, Indore", rating: 5, text: "Good.", synthetic: true },
    { author: "Owner, clinic, Pune", rating: 4, text: "Fine.", synthetic: true },
  ],
});

function renderProduct(product = openProduct, props: Partial<React.ComponentProps<typeof ProductDetail>> = {}) {
  const content = contentFor(product.productName);
  return render(
    <Providers>
      <ProductDetail
        product={product}
        catalogue={catalogue}
        content={{ en: content, hi: content, pa: content }}
        popularity={{}}
        ordersToday={0}
        {...props}
      />
    </Providers>
  );
}
const saveProfile = (profile: object) =>
  sessionStorage.setItem(JOURNEY_STATE_KEY, JSON.stringify({ advisorResult: { profile } }));
const verdict = () => screen.getByTestId("verdict");

describe("ProductDetail", () => {
  beforeEach(() => {
    push.mockClear();
    sessionStorage.clear();
    fakeCartApi();
  });

  it("shows the catalogue mid price and setup fee on every product's page", () => {
    for (const p of catalogue) {
      renderProduct(p);
      expect(screen.getByTestId("pdp-price").textContent, p.productId).toBe(money(getProductMidPrice(p)));
      expect(screen.getByTestId("pdp-setup")).toHaveTextContent(
        p.oneTimeSetupInr > 0 ? `One-time setup fee: ${money(p.oneTimeSetupInr)}` : "No setup fee"
      );
      cleanup();
    }
  });

  it("a no-GSTIN guest sees 'Needs an active GSTIN (R_GSTIN)' with a link to the rule", () => {
    renderProduct(gstinProduct);
    expect(verdict()).toHaveAttribute("data-status", "blocked");
    expect(verdict()).toHaveTextContent("Needs an active GSTIN (R_GSTIN)");
    expect(within(verdict()).getByRole("link", { name: "R_GSTIN" })).toHaveAttribute("href", "/trust#rule-R_GSTIN");
  });

  it("the badge flips with a saved profile that has an active GSTIN, and back without one", () => {
    const big = { segment: "prof", cityTier: 1, employeeCount: 500, numSites: 50 };
    saveProfile({ ...big, hasGstin: true, gstinStatus: "Active" });
    renderProduct(gstinProduct);
    expect(verdict()).toHaveAttribute("data-status", "works");
    expect(verdict()).toHaveTextContent("GSTIN check passed");
    cleanup();

    saveProfile({ ...big, hasGstin: false, gstinStatus: null });
    renderProduct(gstinProduct);
    expect(verdict()).toHaveAttribute("data-status", "blocked");
    expect(verdict()).toHaveTextContent("Needs an active GSTIN (R_GSTIN)");
    expect(verdict()).toHaveTextContent("Based on your journey answers");
  });

  it("labels the reviews as samples and averages only those", () => {
    renderProduct();
    const reviews = screen.getByTestId("reviews");
    expect(reviews).toHaveTextContent("Sample reviews (demo)");
    expect(reviews).toHaveTextContent("not reviews from real customers");
    expect(screen.getByTestId("rating-average")).toHaveTextContent("4.5");
  });

  it("'View in 3D' opens a sheet with the product's viewer", async () => {
    renderProduct();
    const open = screen.getByTestId("view-3d");
    expect(open).toBeEnabled();
    fireEvent.click(open);
    expect(await screen.findByTestId("model-viewer")).toBeInTheDocument();
  });

  it("'Ask about this product' opens Ask Sathi with the product as context and a prefilled question", () => {
    renderProduct();
    const opened = vi.fn();
    window.addEventListener("accel:ask-sathi", opened);
    fireEvent.click(screen.getByTestId("ask-sathi"));
    window.removeEventListener("accel:ask-sathi", opened);
    expect((opened.mock.calls[0][0] as CustomEvent).detail).toEqual({
      context: { page: "product", productId: openProduct.productId },
      prefill: expect.stringContaining(openProduct.productName),
    });
  });

  it("adds from the sticky bar and takes the bundle to the journey", async () => {
    renderProduct();
    fireEvent.click(screen.getByTestId("add-sticky"));
    await within(screen.getByTestId("sticky-bar")).findByRole("button", { name: "Get my price (1 added)" });
    await waitFor(() => expect(readBrowsePicks()).toHaveLength(1));
    expect(readBrowsePicks()).toEqual([{ productId: openProduct.productId, productName: openProduct.productName }]);
    fireEvent.click(within(screen.getByTestId("sticky-bar")).getByRole("button", { name: "Get my price (1 added)" }));
    expect(push).toHaveBeenCalledWith("/journey");
  });

  it("without content it still shows catalogue facts, the verdict and a retry", () => {
    renderProduct(openProduct, { content: null });
    expect(screen.getByRole("alert")).toHaveTextContent("could not be loaded");
    expect(screen.getByTestId("pdp-price")).toBeInTheDocument();
    expect(verdict()).toBeInTheDocument();
    expect(screen.queryByTestId("reviews")).toBeNull();
  });
});
