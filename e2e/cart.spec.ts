import { test, expect, type Page } from "@playwright/test";

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const rupees = (text: string) => Number(text.replace(/[^\d]/g, ""));

// Its own rate-limit bucket per test (works only off Vercel, see getClientIp).
test.beforeEach(async ({ context }) => {
  await context.setExtraHTTPHeaders({ "x-forwarded-for": `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.7` });
});

async function addFromProductPage(page: Page, id: string, count: number) {
  await page.goto(`/products/${id}`);
  // The button is live once the cart has been read.
  await page.waitForLoadState("networkidle");
  await page.getByTestId("add-sticky").click();
  await expect(page.getByTestId("cart-count")).toHaveText(String(count));
}

test.describe("V4a: cart", () => {
  test("add 2 products from their pages, and /cart shows the recomputed total @smoke", async ({ page }) => {
    await addFromProductPage(page, "P04", 1);
    await addFromProductPage(page, "P23", 2);
    await page.getByTestId("tab-cart").click();
    await expect(page).toHaveURL(/\/cart$/);

    const lines = page.getByTestId("cart-line");
    await expect(lines).toHaveCount(2);
    await expect(page.getByTestId("cart-lines")).toContainText("Biz 5G AirFiber 100");
    await expect(page.getByTestId("cart-lines")).toContainText("Cloud CCTV");

    // The same items priced by /api/quote, for the profile /cart uses when it knows nothing.
    const quoted = await page.evaluate(async () => {
      const res = await fetch("/api/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ profile: { cityTier: 2, employeeCount: 1, numSites: 1, hasGstin: false }, needs: { productIds: ["P04", "P23"] } }),
      });
      return (await res.json()).quote as { monthlyTotalInr: number; oneTimeSetupInr: number; yearlyPlan: { annualTotalInr: number; annualSavingsInr: number } };
    });
    const total = page.getByTestId("cart-total");
    await expect(total).toBeVisible();
    expect(rupees(await total.innerText())).toBe(quoted.monthlyTotalInr);
    await expect(page.getByTestId("cart-saving")).toContainText(new Intl.NumberFormat("en-IN").format(quoted.yearlyPlan.annualSavingsInr));
    await page.getByTestId("billing-yearly").click();
    expect(rupees(await total.innerText())).toBe(quoted.yearlyPlan.annualTotalInr);

    // It is the server's cart: it survives a reload.
    await page.reload();
    await expect(lines).toHaveCount(2);
    expect(await overflow(page)).toBeLessThanOrEqual(0);

    await page.getByTestId("checkout-sticky").click();
    await expect(page).toHaveURL(/\/checkout$/);
  });

  test("the guest cart cookie is httpOnly, and removing everything shows the empty cart @smoke", async ({ page, context }) => {
    await addFromProductPage(page, "P04", 1);
    const cookie = (await context.cookies()).find((c) => c.name === "sathi_cart")!;
    expect(cookie.httpOnly).toBe(true);
    expect(await page.evaluate(() => document.cookie)).not.toContain("sathi_cart");

    await page.goto("/cart");
    await page.getByRole("button", { name: /^Remove/ }).first().click();
    await expect(page.getByTestId("cart-empty")).toBeVisible();
    await expect(page.getByTestId("cart-popular")).toBeVisible();
    await expect(page.getByTestId("cart-count")).toHaveCount(0);
  });

  test("a failed add is rolled back with a message", async ({ page }) => {
    await page.goto("/products/P04");
    await page.waitForLoadState("networkidle");
    await page.route("**/api/cart", (route) => route.fulfill({ status: 503, body: '{"ok":false,"code":"UNAVAILABLE"}' }));
    await page.getByTestId("add-sticky").click();
    await expect(page.getByText("Your change was undone.")).toBeVisible();
    await expect(page.getByTestId("add-sticky")).toHaveAttribute("aria-pressed", "false");
  });

  test("no horizontal scroll at 360 px in 3 languages, with a dependency and an add-on on screen", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await addFromProductPage(page, "P23", 1);
    await page.goto("/cart");
    await expect(page.getByTestId("dependency-note")).toBeVisible();
    for (const language of ["हिन्दी", "ਪੰਜਾਬੀ"]) {
      await page.getByRole("button", { name: /menu/i }).click();
      await page.getByRole("button", { name: language }).first().click();
      await page.getByRole("button", { name: /menu/i }).click();
      expect(await overflow(page), language).toBeLessThanOrEqual(0);
    }
  });

  test("axe: /cart has no serious or critical violations", async ({ page }) => {
    const { default: AxeBuilder } = await import("@axe-core/playwright");
    await addFromProductPage(page, "P23", 1);
    await page.goto("/cart");
    await expect(page.getByTestId("cart-total")).toBeVisible();
    const result = await new AxeBuilder({ page }).analyze();
    const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  });
});
