import { test, expect } from "@playwright/test";

// V7a. Playwright's server has no model, so the sample is read from its pre-extracted fields ("Simulated OCR").

test.describe("V7a: reading a document on step 4", () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${Math.floor(10 + Math.random() * 200)}` });
  });

  test("the K07 GST sample shows masked fields and goes to human review @smoke", async ({ page }) => {
    await page.goto("/journey");
    await page.locator("button", { hasText: "I don't have a GSTIN" }).click();
    await page.locator("button", { hasText: "Continue to Advisor" }).click();
    await page.locator("button", { hasText: "Calculate Transparent Quote" }).click();
    await page.locator("button", { hasText: "Continue to Smart KYC (Step 4) →" }).first().click();
    for (const box of ["#consent-eligibility", "#consent-delivery", "#consent-regulatory"]) await page.locator(box).check();
    await page.locator("#btn-agree-consent").click();
    await page.locator("#specimen-btn-K07").click();

    const reader = page.getByTestId("doc-reader");
    await expect(reader).toContainText("never real ones");
    await reader.getByTestId("doc-use-sample").click();
    const result = reader.getByTestId("doc-result");
    await expect(result).toContainText("Simulated OCR", { timeout: 20000 });
    await expect(result).toContainText("07•••••••••P1ZT");
    await expect(result).toContainText("KYC_NAME_MATCH");
    await expect(result).toContainText("Human review");
    await expect(result).not.toContainText("Neha");
    await expect(result).toContainText("Not saved");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await result.scrollIntoViewIfNeeded();
    await reader.screenshot({ path: "docs/v2/screens/V7a/01-k07-human-review.png" });
  });
});
