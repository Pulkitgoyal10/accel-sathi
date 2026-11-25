import { test, expect, type Page } from "@playwright/test";

/** E1: real navigation. The phone's Back button stays inside the journey and keeps answers. */

const STEP = (n: number) => new RegExp(`/journey[?]step=${n}$`);

async function toStep2(page: Page) {
  await page.goto("/journey");
  await expect(page).toHaveURL(STEP(1));
  await page.locator("button", { hasText: "I don't have a GSTIN" }).click();
  await page.locator("button", { hasText: "Continue to Advisor" }).click();
  await expect(page).toHaveURL(STEP(2));
  await expect(page.locator("body")).toContainText("What type of business do you run?");
}

async function toStep3(page: Page) {
  // Change two answers so "kept" is meaningful: a professional office with 3-5 staff.
  await page.getByRole("button", { name: /Professional Office/ }).click();
  await page.getByRole("button", { name: "3–5 staff" }).click();
  await page.locator("button", { hasText: "Calculate Transparent Quote" }).click();
  await expect(page).toHaveURL(STEP(3), { timeout: 30000 });
  await expect(page.getByTestId("monthly-total")).toBeVisible({ timeout: 30000 });
}

test.describe("E1: journey navigation", () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${Math.floor(10 + Math.random() * 200)}` });
  });

  test("phone Back goes one step back, keeps S2 answers, and Forward works @prod", async ({ page }) => {
    await toStep2(page);
    await toStep3(page);

    // Back from S3 lands on S2 with the answers we changed still selected.
    await page.goBack();
    await expect(page).toHaveURL(STEP(2));
    await expect(page.getByRole("button", { name: /Professional Office/ })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "3–5 staff" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: /Retail Store/ })).toHaveAttribute("aria-pressed", "false");

    // Back again lands on S1 (still inside the journey, not on the previous site).
    await page.goBack();
    await expect(page).toHaveURL(STEP(1));
    await expect(page.locator("body")).toContainText("GSTIN");

    // Forward twice returns to S3 with the quote visible.
    await page.goForward();
    await expect(page).toHaveURL(STEP(2));
    await expect(page.getByRole("button", { name: "3–5 staff" })).toHaveAttribute("aria-pressed", "true");
    await page.goForward();
    await expect(page).toHaveURL(STEP(3));
    await expect(page.getByTestId("monthly-total")).toBeVisible();
  });

  test("header back arrow and the stepper go back; a future step is not a button", async ({ page }) => {
    await toStep2(page);
    await toStep3(page);

    // Future steps are not buttons; finished ones are.
    await expect(page.getByRole("button", { name: /Go back to Smart KYC/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Go back to Sathi Advises/ })).toHaveCount(1);

    await page.getByTestId("header-back").click();
    await expect(page).toHaveURL(STEP(2));
    await expect(page.getByRole("button", { name: "3–5 staff" })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: /Go back to Business ID/ }).click();
    await expect(page).toHaveURL(STEP(1));

    // S1's header back arrow leaves the journey for the landing page.
    await page.getByTestId("header-back").click();
    await expect(page).toHaveURL(/\/$/);
    // …and the landing page offers to continue at the furthest step reached (S3, the quote).
    await expect(page.getByTestId("resume-card")).toContainText("Step 3 of 5");
  });

  test("a deep link to ?step=4 on a fresh context lands on S1", async ({ page }) => {
    await page.goto("/journey?step=4");
    await expect(page).toHaveURL(STEP(1));
    await expect(page.locator("body")).toContainText("GSTIN");
    await page.goto("/journey?step=banana");
    await expect(page).toHaveURL(STEP(1));
  });

  test("S3 choices survive going to S4 and back, and Start over clears everything", async ({ page }) => {
    await toStep2(page);
    await toStep3(page);
    const yearly = page.getByRole("checkbox").first();
    await yearly.check();
    await page.locator("button", { hasText: "Continue to Smart KYC" }).first().click();
    await expect(page).toHaveURL(STEP(4));

    await page.goBack();
    await expect(page).toHaveURL(STEP(3));
    await expect(page.getByRole("checkbox").first()).toBeChecked();

    // Start over, with a confirm sheet; then S1 is empty and S3 is unreachable.
    await page.getByTestId("journey-overflow").click();
    await page.getByRole("menuitem", { name: "Start over" }).click();
    await page.getByTestId("start-over-confirm").click();
    await expect(page).toHaveURL(STEP(1));
    await page.goto("/journey?step=3");
    await expect(page).toHaveURL(STEP(1));
  });

  test("after an order, Back never shows an enabled Place order, and S1-S4 are read-only", async ({ page }) => {
    // Seed the finished state the way the journey leaves it, then place the order for real.
    await toStep2(page);
    await toStep3(page);
    await page.locator("button", { hasText: "Continue to Smart KYC" }).first().click();
    await expect(page).toHaveURL(STEP(4));
    await page.locator("#consent-eligibility").check();
    await page.locator("#consent-delivery").check();
    await page.locator("#consent-regulatory").check();
    await page.locator("#btn-agree-consent").click();
    await page.locator("#specimen-btn-K03").click();
    await expect(page.locator("body")).toContainText("Valid", { timeout: 10000 });
    await page.locator("button", { hasText: "Aadhaar e-Sign" }).first().click();
    const esignInput = page.locator("input[placeholder='Type your full name']");
    if (await esignInput.isVisible()) {
      await esignInput.fill("Ganesh Sharma");
      await page.locator("input[type='checkbox']").last().check();
      await page.locator("button", { hasText: "Digitally Sign Application" }).click();
    }
    await page.locator("#btn-proceed-step5").click();
    await expect(page).toHaveURL(STEP(5), { timeout: 20000 });
    await page.getByRole("button", { name: /Authorize Mandate & Place Order/ }).first().click();
    await expect(page.getByTestId("start-new-order")).toBeVisible({ timeout: 20000 });
    // "Back to KYC" is gone once an order exists.
    await expect(page.getByRole("button", { name: /Back to Smart KYC/ })).toHaveCount(0);

    await page.goBack();
    await expect(page).toHaveURL(STEP(4));
    await expect(page.getByRole("status")).toContainText("read-only");
    await expect(page.getByTestId("journey-readonly")).toHaveAttribute("inert", "");
    await expect(page.getByRole("button", { name: /Authorize Mandate & Place Order/ })).toHaveCount(0);
  });
});
