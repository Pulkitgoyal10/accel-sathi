import { test, expect, type Page } from "@playwright/test";
import { fillCartAndSignIn, fillCheckout } from "./helpers/shop";

/** V5a: needs a build, the dev database (migrated) and OTP_MODE=demo. */
const SHOTS = process.env.SCREENSHOT_DIR;
const shot = async (page: Page, name: string, fullPage = false) => {
  if (!SHOTS) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage });
};

test.beforeEach(async ({ context }) => {
  await context.setExtraHTTPHeaders({ "x-forwarded-for": `203.0.113.${Math.floor(10 + Math.random() * 200)}` });
});

test("pay → Run jobs now → the order moves on, with timestamps and a Simulated clock label @smoke", async ({ page }) => {
  test.setTimeout(90_000);
  await fillCartAndSignIn(page);
  await fillCheckout(page);
  await page.getByTestId("place-order").click();
  await expect(page).toHaveURL(/\/pay\/mock\/pi_mock_/);
  await page.getByTestId("outcome-success").click();
  await expect(page.getByTestId("order-status")).toHaveText("Paid");

  await page.goto(`${new URL(page.url()).pathname}?demo=1`);
  await page.getByRole("button", { name: "Open Demo Mode Menu" }).click();
  const run = page.getByTestId("demo-run-jobs");
  await expect(run).toHaveCount(1);
  for (const status of ["Confirmed", "Installing"]) {
    await run.click();
    await expect(run).toContainText("Done. Moved 1");
    await expect(page.getByTestId("order-status")).toHaveText(status);
  }
  await page.getByRole("button", { name: "Close demo menu" }).click();
  const updates = page.getByTestId("order-updates");
  await expect(updates.locator("li")).toHaveCount(4);
  await expect(updates.locator("time")).toHaveCount(4);
  await expect(updates).toContainText("Simulated clock");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await shot(page, "01-order-progress", true);
});
