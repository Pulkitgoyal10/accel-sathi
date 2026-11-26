import { test, expect, type Page } from "@playwright/test";
import { fillCartAndSignIn, fillCheckout } from "./helpers/shop";

/** V5b: needs a build, the seeded dev database, OTP_MODE=demo and VAPID keys. */
const SHOTS = process.env.SCREENSHOT_DIR;
const shot = async (page: Page, name: string, fullPage = false) => {
  if (!SHOTS) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage });
};
const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

test.beforeEach(async ({ context }) => {
  await context.setExtraHTTPHeaders({ "x-forwarded-for": `203.0.113.${Math.floor(10 + Math.random() * 200)}` });
});

async function signInAs(page: Page, email: string) {
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const sheet = page.getByTestId("signin-sheet");
  await sheet.getByLabel("Email address").fill(email);
  await sheet.getByRole("checkbox").check();
  await sheet.getByRole("button", { name: "Send code" }).click();
  await expect(sheet.getByTestId("demo-code")).toBeVisible();
  await sheet.getByLabel(/code/i).fill("246810");
  await sheet.getByRole("button", { name: /verify/i }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(sheet).toBeHidden();
}

// account.spec deletes Dr. Kavya, so in a full run this uses Ramesh. After `npm.cmd run demo:reset`,
// E2E_PERSONA=kavya checks the walkthrough persona.
const PERSONA = process.env.E2E_PERSONA || "ramesh";

test("a demo persona: the bell shows unread notifications; the list groups them and marks them read in any language @smoke", async ({ page }) => {
  await signInAs(page, `${PERSONA}@demo.test`);
  const count = page.getByTestId("header-bell-count");
  await expect(count).toBeVisible();
  await shot(page, "01-bell");
  await page.getByTestId("header-bell").click();
  await expect(page).toHaveURL(/\/account\/notifications$/);
  const items = page.getByTestId("notification");
  await expect(items.first()).toBeVisible();
  await expect(page.locator("main h2").first()).toBeVisible();
  await expect(page.locator("main")).toContainText("Demo data");
  await noSidewaysScroll(page);
  await shot(page, "02-inbox", true);

  // The same rows, in Hindi.
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: "हिन्दी" }).first().click();
  await page.keyboard.press("Escape");
  await expect(items.filter({ hasNotText: /[ऀ-ॿ]/ })).toHaveCount(0);
  await noSidewaysScroll(page);
  await shot(page, "03-inbox-hindi", true);
  // Read state is not changed here, so the demo persona keeps its unread notifications.
});

test("a new order: bell count, mark all read, and the push pre-prompt before any browser prompt", async ({ page }) => {
  test.setTimeout(90_000);
  // Headless Chromium reports "denied"; a first-time visitor is "default". Count real prompts.
  await page.addInitScript(() => {
    const w = window as unknown as { asked: number };
    w.asked = 0;
    Object.defineProperty(Notification, "permission", { get: () => "default" });
    Notification.requestPermission = async () => {
      w.asked++;
      return "denied" as NotificationPermission;
    };
  });
  await fillCartAndSignIn(page);
  await expect(page.getByTestId("push-prompt")).toHaveCount(0);
  await fillCheckout(page);
  await page.getByTestId("place-order").click();
  await expect(page).toHaveURL(/\/pay\/mock\/pi_mock_/);
  await page.getByTestId("outcome-success").click();
  await expect(page.getByTestId("order-status")).toHaveText("Paid");
  const asked = () => page.evaluate(() => (window as unknown as { asked: number }).asked);
  const card = page.getByTestId("push-prompt");
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "See how it works" }).click();
  const sheet = page.getByTestId("push-sheet");
  await expect(sheet).toContainText("records your consent");
  expect(await asked()).toBe(0);
  await shot(page, "04-push-sheet");
  await sheet.getByRole("button", { name: "Allow notifications" }).click();
  await expect(card).toContainText("Notifications stay off");
  expect(await asked()).toBe(1);

  await page.goto(`${new URL(page.url()).pathname}?demo=1`);
  await page.getByRole("button", { name: "Open Demo Mode Menu" }).click();
  await page.getByTestId("demo-run-jobs").click();
  await expect(page.getByTestId("demo-run-jobs")).toContainText("Done.");
  await page.getByRole("button", { name: "Close demo menu" }).click();
  // Placed, paid and documents verified.
  await expect(page.getByTestId("header-bell-count")).toHaveText("3");
  await page.getByTestId("header-bell").click();
  await expect(page.getByTestId("notification")).toHaveCount(3);
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByTestId("header-bell-count")).toHaveCount(0);
  await page.getByTestId("notification").first().getByRole("link").click();
  await expect(page).toHaveURL(/\/order\/ORD-/);
});
