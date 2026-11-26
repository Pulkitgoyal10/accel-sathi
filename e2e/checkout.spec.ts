import { test, expect, type Page } from "@playwright/test";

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

export async function fillCartAndSignIn(page: Page) {
  await page.goto("/products/P04");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("add-sticky").click();
  await expect(page.getByTestId("cart-count")).toHaveText("1");
  await page.goto("/cart");
  await page.getByTestId("checkout-sticky").click();
  await expect(page).toHaveURL(/\/checkout$/);

  // Checkout needs an account: the sign-in sheet opens, and we come back to the same page.
  const sheet = page.getByTestId("signin-sheet");
  await expect(sheet).toBeVisible();
  await sheet.getByLabel("Email address").fill(`e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`);
  await sheet.getByRole("checkbox").check();
  await sheet.getByRole("button", { name: "Send code" }).click();
  const code = (await sheet.getByTestId("demo-code").locator("p").first().innerText()).trim();
  await sheet.getByLabel(/code/i).fill(code);
  await sheet.getByRole("button", { name: /verify/i }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("checkout-review")).toContainText("Biz 5G AirFiber 100");
}

export async function fillCheckout(page: Page) {
  await page.getByTestId("install-city").selectOption("Ludhiana");
  await page.getByTestId("install-area").fill("Main Market");
  for (const p of ["advisor", "kyc", "order_tracking"]) await page.getByTestId(`consent-${p}`).check();
}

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

    await expect(page).toHaveURL(/\/(order|pay)\//);
    const order = await page.evaluate(async (id) => (await (await fetch(`/api/account/orders/${id}`)).json()).order, body.orderId);
    expect(`₹${new Intl.NumberFormat("en-IN").format(order.totalInr)}`).toBe(total.trim());
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
});
