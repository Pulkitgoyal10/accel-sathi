import { test, expect } from "@playwright/test";

test.describe("browse: GST-free quick browse", () => {
  test.beforeEach(async ({ context }) => {
    // Unique client IP per test so rate limits don't interfere.
    const randomIp = `198.51.100.${Math.floor(10 + Math.random() * 200)}`;
    await context.setExtraHTTPHeaders({ "x-forwarded-for": randomIp });
  });

  test("browse: pick a product, run the journey, see it on the S3 receipt @prod", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Browse without the form" }).first().click();
    await expect(page).toHaveURL(/\/products\?nogstin=1$/);

    // Computed count, never a literal.
    const cards = page.getByTestId("product-card");
    await expect(cards.first()).toBeVisible();
    const n = await cards.count();
    expect(n).toBeGreaterThan(0);
    await expect(page.getByTestId("products-count")).toContainText(`${n} of`);

    // Turning the filter off reveals the rest, with R_GSTIN's reason.
    await page.getByTestId("filter-nogstin").click();
    await expect.poll(() => cards.count()).toBeGreaterThan(n);
    await expect(cards.filter({ hasText: "R_GSTIN" })).toHaveCount((await cards.count()) - n);
    await page.getByTestId("filter-nogstin").click();
    await expect.poll(() => cards.count()).toBe(n);

    // Add the first product and ask for the price.
    const first = cards.first();
    const pickedName = (await first.getByRole("heading").innerText()).trim();
    await first.getByRole("button", { name: "Add to bundle" }).click();
    await page.getByRole("button", { name: "Get my price (1 added)" }).click();

    // S1 still runs, GSTIN optional.
    await expect(page).toHaveURL(/\/journey([?]step=1)?$/);
    await page.getByRole("button", { name: "I don't have a GSTIN" }).click();
    await page.getByRole("button", { name: "Continue to Advisor" }).click();

    // S2 shows the pick.
    await expect(page.getByTestId("browse-picked")).toContainText(`You picked ${pickedName}`);
    await page.getByRole("button", { name: "Calculate Transparent Quote" }).click();

    // S3 receipt has the picked product.
    await expect(page.locator("body")).toContainText(pickedName, { timeout: 15000 });
    await expect(page.locator("body")).toContainText("One Transparent Price");

    // No horizontal scroll.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
