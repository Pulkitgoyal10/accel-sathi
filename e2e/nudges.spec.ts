import { test, expect, type Page } from "@playwright/test";

/**
 * V3b: save nudges, saved quotes and resume. Needs a build, the dev database and MongoDB (seeded, for
 * nudge_rules) and OTP_MODE=demo. Each run uses one of Ramesh's 5 codes per 15 minutes.
 */
const SHOTS = process.env.SCREENSHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.waitForTimeout(600); // let animations finish
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

const sheetOf = (page: Page) => page.getByTestId("nudge-sheet");

async function openQuote(page: Page) {
  await page.goto("/journey");
  await page.locator("button", { hasText: "I don't have a GSTIN" }).click();
  await page.locator("button", { hasText: "Continue to Advisor" }).click();
  await page.locator("button", { hasText: "Calculate Transparent Quote" }).click();
  await expect(page.getByTestId("monthly-total")).toBeVisible({ timeout: 30000 });
}

/** Taps an add-on and waits for the server's new price. */
async function toggleAddon(page: Page, index: number) {
  const priced = page.waitForResponse((r) => r.url().endsWith("/api/quote"));
  await page.locator('[data-testid^="addon-P"]').nth(index).click();
  await priced;
}

test.describe("V3b: nudges, saved quotes, resume", () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `203.0.113.${Math.floor(10 + Math.random() * 200)}` });
  });

  test("a guest is offered to save the quote once; dismissing it ends it, and nothing is blocked @smoke", async ({ page }) => {
    await openQuote(page);
    const sheet = sheetOf(page);
    await expect(sheet).toHaveAttribute("data-nudge", "save_after_quote");
    await expect(sheet).toContainText("Save this quote");
    await shot(page, "01-s3-save-quote-nudge");

    // Not a modal: the sticky button above the tab bar is still the topmost thing where it is drawn.
    const sticky = page.getByRole("button", { name: /Continue to Smart KYC/ }).last();
    await sticky.click({ trial: true });

    await sheet.getByRole("button", { name: "Not now" }).click();
    await expect(sheet).toBeHidden();

    // Leave the price step and come back, then reload: it does not return.
    const answers: unknown[] = [];
    page.on("response", async (r) => {
      if (r.url().endsWith("/api/account/nudge")) answers.push(await r.json());
    });
    await page.goBack();
    await expect(page.locator("button", { hasText: "Calculate Transparent Quote" })).toBeVisible();
    await page.goForward();
    await expect(page.getByTestId("monthly-total")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("monthly-total")).toBeVisible();
    await expect.poll(() => answers.length).toBeGreaterThan(0);
    await page.waitForLoadState("networkidle");
    expect(answers.every((a) => JSON.stringify(a) === '{"ok":true,"nudge":null}')).toBe(true);
    await expect(sheet).toBeHidden();
  });

  test("two add-on changes bring the custom-bundle nudge, and KYC start brings its own", async ({ page }) => {
    await openQuote(page);
    await sheetOf(page).getByRole("button", { name: "Not now" }).click();
    await toggleAddon(page, 0);
    await toggleAddon(page, 0);
    await expect(sheetOf(page)).toHaveAttribute("data-nudge", "save_custom_bundle");
    await shot(page, "02-s3-custom-bundle-nudge");
    await page.keyboard.press("Escape");
    await expect(sheetOf(page)).toBeHidden();

    await page.getByRole("button", { name: /Continue to Smart KYC/ }).last().click();
    await expect(sheetOf(page)).toHaveAttribute("data-nudge", "save_kyc_progress");
    await expect(sheetOf(page)).toContainText("Documents are never stored");
    await shot(page, "03-s4-kyc-nudge");
    await sheetOf(page).getByRole("button", { name: "Sign in to save" }).click();
    await expect(page.getByTestId("signin-sheet")).toBeVisible();
    await expect(sheetOf(page)).toBeHidden();
  });

  test("with the KYC nudge open, the consent button can still be reached and pressed", async ({ page }) => {
    await openQuote(page);
    await page.getByRole("button", { name: /Continue to Smart KYC/ }).last().click();
    await expect(sheetOf(page)).toHaveAttribute("data-nudge", "save_kyc_progress");
    for (const box of ["#consent-eligibility", "#consent-delivery", "#consent-regulatory"]) await page.locator(box).check();
    await page.locator("#btn-agree-consent").click();
    await expect(page.locator("#specimen-btn-K01")).toBeVisible();
    // The nudge was never dismissed to get there.
    await expect(sheetOf(page)).toBeVisible();
  });

  test("three minutes on the price step brings the custom-bundle nudge", async ({ page }) => {
    await page.clock.install();
    await openQuote(page);
    await sheetOf(page).getByRole("button", { name: "Not now" }).click();
    await page.clock.fastForward(179_000);
    await expect(sheetOf(page)).toBeHidden();
    await page.clock.fastForward(2_000);
    await expect(sheetOf(page)).toHaveAttribute("data-nudge", "save_custom_bundle");
  });

  for (const [lang, label] of [
    ["hi", "हिन्दी"],
    ["pa", "ਪੰਜਾਬੀ"],
  ] as const) {
    test(`the nudge reads in ${lang} and fits the phone`, async ({ page }) => {
      await openQuote(page);
      await expect(sheetOf(page)).toBeVisible();
      await page.getByRole("button", { name: "Open menu" }).click();
      await page.locator("#site-menu").getByRole("button", { name: label }).click();
      await page.getByRole("button", { name: "Close menu" }).click();
      await expect(sheetOf(page)).not.toContainText("nudge.");
      await expect(sheetOf(page)).not.toContainText("Save this quote");
      await shot(page, `04-nudge-${lang}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }

  test("Ramesh saves a quote; the home page offers to continue and reopens it, re-checked @smoke", async ({ page }) => {
    await openQuote(page);
    const total = (await page.getByTestId("monthly-total").textContent())!;
    await sheetOf(page).getByRole("button", { name: "Sign in to save" }).click();
    const signIn = page.getByTestId("signin-sheet");
    await signIn.getByLabel("Email address").fill("ramesh@demo.test");
    await signIn.getByRole("checkbox").check();
    await signIn.getByRole("button", { name: "Send code" }).click();
    await signIn.getByLabel("6-digit code").fill("246810");
    await signIn.getByRole("button", { name: "Verify and sign in" }).click();
    await signIn.getByRole("button", { name: "Done" }).click();
    await expect(page.getByTestId("quote-saved")).toBeVisible();
    await expect(sheetOf(page)).toBeHidden();
    await shot(page, "05-signed-in-quote-saved");

    // A new visit: nothing left in the tab, only the account.
    await page.evaluate(() => sessionStorage.clear());
    await page.goto("/");
    const card = page.getByTestId("account-resume");
    await expect(card).toContainText("Continue where you left off");
    await expect(card).toContainText(`Saved quote: ${total} a month`);
    await expect(page.getByTestId("resume-card")).toHaveCount(0);
    await shot(page, "06-home-continue");

    await card.getByRole("button", { name: "Open saved quote" }).click();
    await expect(page.getByTestId("quote-verified")).toContainText("same items and the same price");
    await shot(page, "07-home-quote-verified");
    await card.getByRole("button", { name: "Continue with this quote" }).click();
    await expect(page).toHaveURL(/\/journey\?step=3/);
    await expect(page.getByTestId("monthly-total")).toHaveText(total);

    await page.getByTestId("save-progress").getByRole("button", { name: "Sign out" }).click();
    // Exact: the signed-in card has a "Save quote" button, which must not count as signed out.
    await expect(page.getByTestId("save-progress").getByRole("button", { name: "Save", exact: true })).toBeVisible();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.getByTestId("account-resume")).toHaveCount(0);
  });

  test("a guest's home page shows no account card", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(page.getByTestId("account-resume")).toHaveCount(0);
  });
});
