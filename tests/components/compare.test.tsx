import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { CompareView } from "@/components/compare/CompareView";
import { ProductsExplorer } from "@/components/products/ProductsExplorer";
import { compareUrl, COMPARE_KEY, MAX_COMPARE, parseCompareIds, readCompare, saveCompare, toggleCompare } from "@/lib/compare";
import { getCatalogue } from "@/server/data";
import { catalogueOnlyExtras } from "@/server/productListing";
import { getProductMidPrice } from "@/domain/catalogue";
import { productVerdict } from "@/domain/productPage";
import { fakeCartApi, Providers } from "../helpers/cartFetch";

const push = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace, refresh: vi.fn() }) }));

const catalogue = getCatalogue();
const known = new Set(catalogue.map((p) => p.productId));
const money = (n: number) => `₹${new Intl.NumberFormat("en-IN").format(n)}`;

beforeEach(() => {
  sessionStorage.clear();
  replace.mockClear();
  fakeCartApi();
});

describe("compare: at most 3", () => {
  it("is 3", () => expect(MAX_COMPARE).toBe(3));

  it("refuses a fourth, but still lets one be removed", () => {
    let ids: string[] = [];
    for (const id of ["P01", "P02", "P03", "P04"]) ids = toggleCompare(ids, id);
    expect(ids).toEqual(["P01", "P02", "P03"]);
    expect(toggleCompare(ids, "P02")).toEqual(["P01", "P03"]);
  });

  it("keeps only 3 exact, known, different IDs from the link", () => {
    expect(parseCompareIds("P01,P02,P03,P04", known)).toEqual({ ids: ["P01", "P02", "P03"], truncated: true, unknown: false });
    expect(parseCompareIds("P01,P01,p02,P99,<x>,P03", known)).toEqual({ ids: ["P01", "P03"], truncated: false, unknown: true });
    for (const bad of [undefined, "", ["P01", "P02"], "x".repeat(5000)]) {
      expect(parseCompareIds(bad, known).ids).toEqual([]);
    }
  });

  it("never reads more than 3 back from the tab, even if storage was edited", () => {
    sessionStorage.setItem(COMPARE_KEY, JSON.stringify(["P01", "P02", "P03", "P04", "nope"]));
    expect(readCompare()).toEqual(["P01", "P02", "P03"]);
    saveCompare(["P05", "P06", "P07", "P08"]);
    expect(readCompare()).toEqual(["P05", "P06", "P07"]);
  });

  it("on the products page the 4th box is disabled and the tray links to the table", () => {
    render(
      <Providers>
        <ProductsExplorer products={catalogue} extras={catalogueOnlyExtras(catalogue)} contentFailed={false} todayCounts={{}} popularity={{}} />
      </Providers>
    );
    const boxes = () => screen.getAllByRole("checkbox") as HTMLInputElement[];
    fireEvent.click(boxes()[0]);
    expect(within(screen.getByTestId("compare-tray")).getByTestId("compare-go")).toBeDisabled();
    fireEvent.click(boxes()[1]);
    fireEvent.click(boxes()[2]);
    expect(boxes()[3]).toBeDisabled();
    expect(screen.getByTestId("compare-go")).toHaveAttribute("href", compareUrl(readCompare()));
    // removing from the tray frees a place
    fireEvent.click(within(screen.getByTestId("compare-tray")).getAllByRole("button", { name: /Remove .* from compare/ })[0]);
    expect(readCompare()).toHaveLength(2);
    expect(boxes()[3]).not.toBeDisabled();
  });
});

describe("compare table", () => {
  const ids = ["P01", "P03", "P23"];
  const specs = Object.fromEntries(
    ids.map((id) => {
      const rows = [{ label: "Category", value: id }, ...(id === "P23" ? [{ label: "Resolution", value: "HD" }] : [])];
      return [id, { en: rows, hi: rows, pa: rows }];
    })
  );
  const renderTable = (list = ids) =>
    render(
      <Providers>
        <CompareView catalogue={catalogue} ids={list} specs={specs} truncated={false} unknown={false} />
      </Providers>
    );
  const cell = (attr: string, id: string) =>
    document.querySelector(`td[data-attr="${attr}"][data-product-id="${id}"]`) as HTMLElement;

  it("shows catalogue prices and a rules verdict for each product", () => {
    renderTable();
    for (const id of ids) {
      const p = catalogue.find((x) => x.productId === id)!;
      expect(cell("price", id)).toHaveTextContent(money(getProductMidPrice(p)));
      expect(cell("range", id)).toHaveTextContent(`${money(p.priceMinInrPerMonth)} – ${money(p.priceMaxInrPerMonth)}`);
      expect(within(cell("eligibility", id)).getByTestId("compare-verdict")).toHaveAttribute("data-status", productVerdict(p).status);
    }
    expect(cell("eligibility", "P03")).toHaveTextContent("Needs an active GSTIN");
    expect(within(cell("eligibility", "P03")).getByRole("link", { name: "R_GSTIN" })).toHaveAttribute("href", "/trust#rule-R_GSTIN");
  });

  it("lines up specs by name, with a dash where a product has none", () => {
    renderTable();
    const headers = [...document.querySelectorAll("tbody th")].map((th) => th.textContent);
    expect(headers).toContain("Resolution");
    const rowIndex = [...document.querySelectorAll("td")].filter((td) => td.textContent === "HD");
    expect(rowIndex).toHaveLength(1);
    expect([...document.querySelectorAll("td")].filter((td) => td.textContent === "—")).toHaveLength(2);
  });

  it("removing a column updates the link and the tab's selection", () => {
    saveCompare(ids);
    renderTable();
    fireEvent.click(screen.getByRole("button", { name: "Remove Biz Fibre 100 from compare" }));
    expect(replace).toHaveBeenCalledWith("/compare?ids=P03,P23", { scroll: false });
    expect(readCompare()).toEqual(["P03", "P23"]);
  });

  it("with fewer than 2 products it asks for more instead of showing a table", () => {
    renderTable(["P01"]);
    expect(screen.getByTestId("compare-empty")).toHaveTextContent("at least 2");
    expect(screen.queryByTestId("compare-table")).toBeNull();
  });
});
