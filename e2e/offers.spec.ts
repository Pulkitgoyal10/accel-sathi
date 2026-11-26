import { test, expect, type Page } from "@playwright/test";

const SHOTS = process.env.SCREENSHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
};
const rupees = (text: string) => Number(text.replace(/[^\d]/g, ""));

test.beforeEach(async ({ context }) => {
  await context.setExtraHTTPHeaders({ "x-forwarded-for": `192.0.2.${Math.floor(10 + Math.random() * 200)}` });
});

async function add(page: Page, id: string, count: number) {
  await page.goto(`/products/${id}`);
  await page.waitForLoadState("networkidle");
  await page.getByTestId("add-sticky").click();
  await expect(page.getByTestId("cart-count")).toHaveText(String(count));
}

test.describe("V4d: offers", () => {
  test("adding Secure Wi-Fi shows the waiver, and the setup total does not grow by its fee @smoke", async ({ page }) => {
    await add(page, "P04", 1);
    await page.goto("/cart");
    const setup = page.getByTestId("cart-setup");
    await expect(setup).toBeVisible();
    const before = await setup.innerText();

    await add(page, "P22", 2);
    await page.goto("/cart");
    await expect(page.getByTestId("line-offer")).toContainText("Setup fee ₹1,000 waived (Demo offer · R_OFFER_WIFI)");
    await expect(setup).toHaveText(before);
    const strip = page.getByTestId("offer-strip");
    await expect(strip).toContainText("Setup fee waived");
    // Every offer carries a label, and only the yearly rule is not a demo offer.
    for (const offer of await strip.getByTestId("offer").all()) {
      await expect(offer).toContainText((await offer.getAttribute("data-demo")) === "true" ? "Demo offer" : "Pricing rule");
    }
    expect(rupees(await page.getByTestId("cart-total").innerText())).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await shot(page, "01-cart-offers");
  });

  test("the journey quote counts down from its signed token", async ({ page }) => {
    await page.goto("/journey");
    await page.locator("button", { hasText: "I don't have a GSTIN" }).click();
    await page.locator("button", { hasText: "Continue to Advisor" }).click();
    await page.locator("button", { hasText: "Calculate Transparent Quote" }).click();
    const held = page.getByTestId("price-held");
    await expect(held).toContainText(/Price held for 1:59:\d\d/, { timeout: 30000 });
    const first = await held.innerText();
    await expect(held).not.toHaveText(first);
    await expect(page.getByTestId("offer-strip")).toBeVisible();
    await shot(page, "02-quote-countdown");
  });
});
