import { expect, type Page } from "@playwright/test";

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
  await expect(sheet).toBeHidden();
  await expect(page.getByTestId("checkout-review")).toContainText("Biz 5G AirFiber 100");
}

export async function fillCheckout(page: Page) {
  await page.getByTestId("install-city").selectOption("Ludhiana");
  await page.getByTestId("install-area").fill("Main Market");
  for (const p of ["advisor", "kyc", "order_tracking"]) await page.getByTestId(`consent-${p}`).check();
}
