import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { LocaleProvider } from "@/context/LocaleContext";
import { BrowseList } from "@/components/browse/BrowseList";
import { getCatalogue } from "@/server/data";
import { splitByGstin } from "@/domain/browse";
import { BROWSE_PICK_KEY, JOURNEY_STATE_KEY, readBrowsePick } from "@/lib/browsePick";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const split = splitByGstin(getCatalogue());

function renderList() {
  return render(
    <LocaleProvider>
      <BrowseList total={split.total} available={split.available} needGstin={split.needGstin} />
    </LocaleProvider>,
  );
}

describe("BrowseList", () => {
  beforeEach(() => {
    push.mockClear();
    sessionStorage.clear();
  });

  it("shows only the products that need no GSTIN, with a computed count", () => {
    renderList();
    expect(screen.getAllByTestId("browse-available")).toHaveLength(split.available.length);
    expect(screen.queryAllByTestId("browse-need-gstin")).toHaveLength(0);
    expect(screen.getByTestId("browse-count")).toHaveTextContent(
      `${split.available.length} of ${split.total} products need no GSTIN`,
    );
  });

  it("toggle text is computed, and reveals exactly the rest with R_GSTIN's reason", () => {
    renderList();
    const toggle = screen.getByTestId("browse-toggle");
    expect(toggle).toHaveTextContent(`Show all ${split.total} · ${split.needGstin.length} need a GSTIN`);
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);
    const revealed = screen.getAllByTestId("browse-need-gstin");
    expect(revealed.map((el) => el.getAttribute("data-product-id"))).toEqual(
      split.needGstin.map((p) => p.productId),
    );
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(revealed[0]).toHaveTextContent(`R_GSTIN: ${split.needGstin[0].gstinReason}`);

    fireEvent.click(toggle);
    expect(screen.queryAllByTestId("browse-need-gstin")).toHaveLength(0);
  });

  it("picking a product stores it, resets old journey state and goes to the journey", () => {
    sessionStorage.setItem(JOURNEY_STATE_KEY, JSON.stringify({ currentStep: 4 }));
    renderList();
    fireEvent.click(screen.getAllByRole("button", { name: "Pick this" })[0]);

    const first = split.available[0];
    expect(readBrowsePick()).toEqual({ productId: first.productId, productName: first.productName });
    expect(sessionStorage.getItem(JOURNEY_STATE_KEY)).toBeNull();
    expect(sessionStorage.getItem(BROWSE_PICK_KEY)).not.toBeNull();
    expect(push).toHaveBeenCalledWith("/journey");
  });
});
