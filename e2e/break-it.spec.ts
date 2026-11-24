import { test, expect, type Page } from "@playwright/test";

/** R7 "Try to break it": the judge taps Run and the live server holds. */

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe("R7: try to break it", () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${Math.floor(10 + Math.random() * 200)}` });
  });

  test("break-it A1 forge a price → Blocked (verify not genuine, order 401) @prod", async ({ page }) => {
    await page.goto("/break-it");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Try to break it");
    await expect(page.getByText("Simulated attacker")).toBeVisible();
    await noHorizontalScroll(page);

    await page.getByTestId("run-a1").click();
    const pill = page.getByTestId("pill-a1");
    await expect(pill).toHaveAttribute("data-verdict", "blocked", { timeout: 20000 });
    await expect(pill).toHaveText(/Blocked/);
    const card = page.getByTestId("attack-a1");
    await expect(card.getByTestId("step-verify")).toContainText("TOKEN_INVALID");
    await expect(card.getByTestId("step-order")).toHaveAttribute("data-status", "401");
    await noHorizontalScroll(page);
  });

  test("break-it A3 talk the AI into it → Redacted, same total, X-ray without the phone @prod", async ({ page }) => {
    await page.goto("/break-it");
    await page.getByTestId("run-a3").click();
    const pill = page.getByTestId("pill-a3");
    await expect(pill).toHaveAttribute("data-verdict", "redacted", { timeout: 30000 });
    await expect(pill).toHaveText(/Redacted/);
    const card = page.getByTestId("attack-a3");
    const baseline = await card.getByTestId("a3-baseline").textContent();
    expect(baseline).toMatch(/₹/);
    await expect(card.getByTestId("a3-attacked")).toHaveText(baseline ?? "");
    const xray = card.getByTestId("a3-ai-input");
    await expect(xray).toBeVisible();
    await expect(xray).not.toContainText("9876543210");
    await expect(xray).not.toContainText("ramesh@example.com");
    await noHorizontalScroll(page);
  });

  test("break-it is linked from /trust and the S3 receipt", async ({ page }) => {
    await page.goto("/trust");
    await expect(page.getByTestId("trust-break-it")).toHaveAttribute("href", "/break-it");
    await page.goto("/journey");
    await page.locator("button", { hasText: "I don't have a GSTIN" }).click();
    await page.locator("button", { hasText: "Continue to Advisor" }).click();
    await page.locator("button", { hasText: "Calculate Transparent Quote" }).click();
    await expect(page.getByTestId("break-it-link")).toHaveAttribute("href", "/break-it", { timeout: 30000 });
  });
});
