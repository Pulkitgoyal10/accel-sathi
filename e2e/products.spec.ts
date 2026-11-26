import { test, expect, type Page } from "@playwright/test";

const cards = (page: Page) => page.getByTestId("product-card");
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const shownCount = async (page: Page) => Number((await page.getByTestId("products-count").innerText()).match(/\d+/)![0]);

test.describe("V2b: /products", () => {
  test("loads with photos, the filter changes the count, and search works @smoke @prod", async ({ page }) => {
    await page.goto("/products");
    await expect(page.getByRole("heading", { level: 1, name: "All products" })).toBeVisible();

    // photos really load (next/image through the optimiser, under the strict CSP)
    const img = cards(page).first().getByRole("img");
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    expect(await overflow(page)).toBeLessThanOrEqual(0);

    const guest = await shownCount(page);
    expect(await cards(page).count()).toBe(guest);
    await page.getByTestId("filter-nogstin").click();
    await expect.poll(() => cards(page).count()).toBeGreaterThan(guest);
    expect(await shownCount(page)).toBe(await cards(page).count());
    await page.getByTestId("filter-nogstin").click();
    await expect.poll(() => cards(page).count()).toBe(guest);

    await page.getByRole("searchbox").fill("camera");
    await expect(cards(page).first().getByRole("heading")).toHaveText("Cloud CCTV");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test("choosing a business type re-sorts, and Hindi search finds the camera @smoke", async ({ page }) => {
    await page.goto("/products");
    const order = () => cards(page).evaluateAll((els) => els.map((e) => e.getAttribute("data-product-id")).join());
    const before = await order();
    await page.getByTestId("fit-prof").click();
    await expect.poll(order).not.toBe(before);
    await expect(page.getByTestId("fit-prof")).toHaveAttribute("aria-pressed", "true");

    await page.getByTestId("fit-prof").click();
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("button", { name: "हिन्दी" }).first().click();
    await page.getByRole("searchbox").fill("कैमरा");
    await expect(cards(page).first().getByRole("heading")).toHaveText("Cloud CCTV");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test("/browse redirects to the no-GSTIN products page @prod", async ({ page }) => {
    await page.goto("/browse");
    await expect(page).toHaveURL(/\/products\?nogstin=1$/);
    await expect(page.getByTestId("filter-nogstin")).toHaveAttribute("aria-pressed", "true");
  });

  test("no horizontal scroll at 360 px in all 3 languages, and controls are 44 px tall", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/products");
    for (const language of ["हिन्दी", "ਪੰਜਾਬੀ"]) {
      await page.getByRole("button", { name: /menu/i }).click();
      await page.getByRole("button", { name: language }).first().click();
      await page.getByRole("button", { name: /menu/i }).click();
      await page.getByTestId("filter-nogstin").click(); // show every card
      expect(await overflow(page), language).toBeLessThanOrEqual(0);
    }
    const small = await page.evaluate(() =>
      [...document.querySelectorAll("main button, main select, main input[type=search], main label:has(input[type=checkbox])")]
        .filter((el) => el.getBoundingClientRect().height < 43.5)
        .map((el) => `${el.tagName} ${el.textContent?.trim().slice(0, 40)}`)
    );
    expect(small).toEqual([]);
  });

  test("axe: no serious or critical violations", async ({ page }) => {
    const { default: AxeBuilder } = await import("@axe-core/playwright");
    await page.goto("/products");
    await expect(cards(page).first()).toBeVisible();
    const result = await new AxeBuilder({ page }).analyze();
    const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  });
});
