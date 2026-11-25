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
    await expect(page).toHaveURL(/\/browse$/);

    // Computed count, never a literal.
    const available = page.getByTestId("browse-available");
    const n = await available.count();
    expect(n).toBeGreaterThan(0);
    await expect(page.getByTestId("browse-count")).toContainText(`${n} of`);

    // Toggle reveals the rest, each with R_GSTIN's reason.
    const toggle = page.getByTestId("browse-toggle");
    await expect(toggle).toContainText(`Show all`);
    await toggle.click();
    const need = page.getByTestId("browse-need-gstin");
    expect(await need.count()).toBeGreaterThan(0);
    await expect(need.first()).toContainText("R_GSTIN");
    await expect(toggle).toContainText(`Hide the ${await need.count()} that need a GSTIN`);

    // Pick the first available product.
    const first = available.first();
    const pickedName = (await first.getByRole("heading").innerText()).trim();
    await first.getByRole("button", { name: "Pick this" }).click();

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
