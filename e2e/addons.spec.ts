import { test, expect, type Page } from "@playwright/test";

/** "â‚¹2,046" -> 2046 */
const rupees = (text: string | null) => Number((text ?? "").replace(/[^\d]/g, ""));

async function openKiranaQuote(page: Page) {
  await page.goto("/journey");
  await page.locator("button", { hasText: "I don't have a GSTIN" }).click();
  await page.locator("button", { hasText: "Continue to Advisor" }).click();
  await page.locator("button", { hasText: "Calculate Transparent Quote" }).click();
  await expect(page.locator("body")).toContainText("Biz 5G AirFiber 100", { timeout: 30000 });
}

test.describe("R2a: add-ons from the catalogue", () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${Math.floor(10 + Math.random() * 200)}` });
  });

  test("kirana S3: tapping Cloud CCTV adds its line and moves the total by exactly that line", async ({ page }) => {
    await openKiranaQuote(page);
    const total = page.getByTestId("monthly-total");
    const before = rupees(await total.textContent());

    const cctvCard = page.locator('button[data-testid^="addon-"]', { hasText: "Cloud CCTV" });
    await expect(cctvCard).toHaveCount(1);
    await expect(cctvCard.getByTestId("addon-also-adds")).toHaveCount(0);
    // Static IP on AirFiber discloses the fibre auto-add before the tap.
    await expect(page.locator('button[data-testid^="addon-"]', { hasText: "Static IP" }).getByTestId("addon-also-adds")).toContainText("(rule R_DEP)");

    await cctvCard.click();
    const line = page.locator('[data-testid^="receipt-line-"]', { hasText: "Cloud CCTV" });
    await expect(line).toHaveCount(1, { timeout: 15000 });
    await expect(page.getByTestId("rules-updated")).toBeVisible();
    const lineAmount = rupees(await line.getByTestId("line-amount").textContent());
    expect(lineAmount).toBeGreaterThan(0);
    await expect.poll(async () => rupees(await total.textContent())).toBe(before + lineAmount);
  });

  test("sticky CTA never covers the end of the quote screen", async ({ page }) => {
    await openKiranaQuote(page);
    // The offer strip arrives after the quote and makes the page taller (V4d).
    await expect(page.getByTestId("offer-strip")).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const cta = page.locator("div.fixed.bottom-0").filter({ hasText: "Continue to Smart KYC" });
    // The sticky bar is mobile-only (StickyCTA is `md:hidden`, 768 px and up). On wider screens
    // nothing is fixed to the bottom, so the in-flow CTA must be visible instead.
    if ((page.viewportSize()?.width ?? 0) >= 768) {
      await expect(cta).toBeHidden();
      await expect(page.locator("button:visible", { hasText: "Continue to Smart KYC" }).first()).toBeVisible();
      return;
    }
    await expect(cta).toBeVisible();
    const ctaBox = await cta.boundingBox();
    const lastBox = await page.getByTestId("handoff-link").boundingBox();
    expect(ctaBox && lastBox).toBeTruthy();
    expect(lastBox!.y + lastBox!.height).toBeLessThanOrEqual(ctaBox!.y);
  });
});
