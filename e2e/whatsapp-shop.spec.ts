import { expect, test } from "@playwright/test";

test.describe("V10b: WhatsApp-style shop and trust upgrades", () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${Math.floor(10 + Math.random() * 200)}` });
  });

  test("a chat goes from a question to a paid test order @smoke", async ({ page }) => {
    test.setTimeout(90000);
    await page.goto("/whatsapp");
    await page.getByTestId("wa-mode-shop").click();
    await expect(page.getByTestId("wa-shop")).toContainText("not the Meta WhatsApp API");

    await page.getByRole("textbox", { name: "Type a message" }).fill("mere kirane ke liye plan?");
    await page.getByRole("button", { name: "Send" }).click();
    await page.getByTestId("wa-save-offer").click({ timeout: 20000 });

    await page.getByTestId("wa-agree").check();
    await page.getByTestId("wa-sign-in").click();
    await expect(page.getByTestId("wa-quote")).toContainText("₹", { timeout: 30000 });

    // Nothing is ordered until the three consents are given.
    await expect(page.getByTestId("wa-order")).toBeDisabled();
    await page.getByTestId("wa-consent").check();
    await page.getByTestId("wa-order").click();
    await page.getByTestId("wa-pay").click({ timeout: 20000 });

    await expect(page.getByTestId("wa-paid")).toContainText("Payment confirmed (test money)", { timeout: 30000 });
    await expect(page.getByTestId("route-tracker")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: "docs/v2/screens/V10/whatsapp-paid.png" });
  });

  test("/trust shows the data map; /break-it A5 and A6 are blocked @smoke", async ({ page }) => {
    await page.goto("/trust");
    for (const store of ["browser", "redis", "postgres", "mongo"]) await expect(page.getByTestId(`store-${store}`)).toBeVisible();
    await page.getByTestId("data-map").screenshot({ path: "docs/v2/screens/V10/trust-data-map.png" });

    await page.goto("/break-it");
    await page.waitForLoadState("networkidle");
    for (const id of ["a5", "a6"]) {
      await page.getByTestId(`run-${id}`).click();
      await expect(page.getByTestId(`pill-${id}`)).toHaveAttribute("data-verdict", "blocked", { timeout: 30000 });
    }
    await page.getByTestId("attack-a6").screenshot({ path: "docs/v2/screens/V10/break-it-a6.png" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
});
