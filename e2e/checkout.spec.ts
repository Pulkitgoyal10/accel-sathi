import { test, expect, type Page } from "@playwright/test";
import { fillCartAndSignIn, fillCheckout } from "./helpers/shop";

/** V4b: needs a build, the dev database (migrated) and OTP_MODE=demo. Each test signs in a new demo user. */
const SHOTS = process.env.SCREENSHOT_DIR;
const shot = async (page: Page, name: string, fullPage = false) => {
  if (!SHOTS) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage });
};

test.beforeEach(async ({ context }) => {
  await context.setExtraHTTPHeaders({ "x-forwarded-for": `203.0.113.${Math.floor(10 + Math.random() * 200)}` });
});

test.describe("V4b: checkout", () => {
  test("cart → sign in → review → place order → a PENDING order on the account @smoke", async ({ page }) => {
    await fillCartAndSignIn(page);
    await page.getByTestId("place-order").click();
    await expect(page.getByTestId("checkout-problem")).toContainText("tick all three");
    await fillCheckout(page);
    await shot(page, "01-checkout", true);
    const total = await page.getByTestId("checkout-total").innerText();

    const placed = page.waitForResponse((r) => r.url().endsWith("/api/order") && r.request().method() === "POST");
    await page.getByTestId("place-order").click();
    const body = (await (await placed).json()) as { stored: boolean; status: string; orderId: string };
    expect(body).toMatchObject({ stored: true, status: "PENDING" });

    await expect(page).toHaveURL(/\/pay\/mock\//);
    const order = await page.evaluate(async (id) => (await (await fetch(`/api/account/orders/${id}`)).json()).order, body.orderId);
    expect(`₹${new Intl.NumberFormat("en-IN").format(order.totalInr)}`).toBe(total.trim());
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
});

async function placeToPayPage(page: Page) {
  await fillCartAndSignIn(page);
  await fillCheckout(page);
  await page.getByTestId("place-order").click();
  await expect(page).toHaveURL(/\/pay\/mock\/pi_mock_/);
  await expect(page.getByTestId("test-mode-banner")).toBeVisible();
  await expect(page.getByTestId("upi-qr")).toBeVisible();
}

const ordersOnAccount = async (page: Page) => {
  await page.goto("/account/orders");
  await expect(page.getByTestId("order-row").first()).toBeVisible();
  return page.getByTestId("order-row");
};

test.describe("V4c: mock payments", () => {
  test("cart → checkout → pay Success → order PAID → the receipt PNG loads @smoke", async ({ page }) => {
    await placeToPayPage(page);
    expect(await page.locator('input[autocomplete^="cc-"]').count()).toBe(0);
    await shot(page, "02-pay", true);
    await page.getByTestId("outcome-success").click();
    await expect(page.getByTestId("paid")).toContainText("Payment confirmed");
    await expect(page.getByTestId("order-status")).toHaveText("Paid");
    const image = page.getByTestId("receipt-image");
    await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth), { timeout: 20000 }).toBe(800);
    await expect(page.getByTestId("order-tracker")).toBeVisible();
    await expect(page.getByTestId("cart-count")).toHaveCount(0);
    await shot(page, "03-paid", true);
    const receipt = await page.request.get((await image.getAttribute("src"))!);
    expect(receipt.headers()["content-type"]).toBe("image/png");
    if (SHOTS) (await import("node:fs")).writeFileSync(`${SHOTS}/04-receipt.png`, await receipt.body());
    await expect(await ordersOnAccount(page)).toHaveCount(1);
    await shot(page, "05-orders");
  });

  test("Failure → 'Payment failed — retry' → back to checkout with the cart intact", async ({ page }) => {
    await placeToPayPage(page);
    await page.getByTestId("outcome-failure").click();
    await expect(page.getByTestId("cancelled")).toContainText("Payment failed — retry");
    await shot(page, "06-failed");
    await page.getByTestId("cancelled").getByRole("link", { name: "Try again" }).click();
    await expect(page.getByTestId("checkout-review")).toContainText("Biz 5G AirFiber 100");
  });

  test("Double tap leaves one order, paid once", async ({ page }) => {
    await placeToPayPage(page);
    await page.getByTestId("outcome-double").click();
    await expect(page.getByTestId("paid")).toBeVisible();
    await expect(await ordersOnAccount(page)).toHaveCount(1);
    await expect(page.getByTestId("order-chip")).toHaveText("Paid");
  });

  test("Slow bank: the page waits, then succeeds", async ({ page }) => {
    test.setTimeout(90_000);
    await placeToPayPage(page);
    await page.getByTestId("outcome-slow").click();
    await expect(page.getByTestId("confirming")).toContainText("Confirming payment");
    await shot(page, "07-confirming");
    await expect(page.getByTestId("paid")).toBeVisible({ timeout: 45_000 });
  });
});
