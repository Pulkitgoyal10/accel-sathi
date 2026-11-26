import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";

/**
 * V3c: /account and the Privacy Center. Needs a build, the dev database (seeded) and OTP_MODE=demo.
 * NOT tagged @prod: it deletes an account. It deletes Dr. Kavya, so run `npm.cmd run demo:reset`
 * afterwards. It still passes without that: she then signs in to a new, empty account.
 */
const SHOTS = process.env.SCREENSHOT_DIR;
const shot = async (page: Page, name: string, fullPage = false) => {
  if (!SHOTS) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage });
};
const sessionCookie = async (page: Page) => (await page.context().cookies()).find((c) => c.name.endsWith("session_token"));

/** Fills the sign-in sheet that is already open, with the code the demo shows. */
async function signInOnSheet(page: Page, email: string) {
  const sheet = page.getByTestId("signin-sheet");
  await sheet.getByLabel("Email address").fill(email);
  await sheet.getByRole("checkbox").check();
  await sheet.getByRole("button", { name: "Send code" }).click();
  const code = (await sheet.getByTestId("demo-code").textContent())!.match(/\d{6}/)![0];
  await sheet.getByLabel("6-digit code").fill(code);
  await sheet.getByRole("button", { name: "Verify and sign in" }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(sheet).toBeHidden();
}

test.describe("V3c: account and privacy", () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `192.0.2.${Math.floor(10 + Math.random() * 200)}` });
  });

  test("Dr. Kavya: sign in → /account → download → delete → signed out @smoke", async ({ page }) => {
    await page.goto("/journey");
    await page.locator("button", { hasText: "I don't have a GSTIN" }).click();
    await page.locator("button", { hasText: "Continue to Advisor" }).click();
    await page.locator("button", { hasText: "Calculate Transparent Quote" }).click();
    await expect(page.getByTestId("monthly-total")).toBeVisible({ timeout: 30000 });
    await page.getByTestId("save-progress").getByRole("button", { name: "Save" }).click();
    await signInOnSheet(page, "kavya@demo.test");
    await expect(page.getByTestId("quote-saved")).toBeVisible();

    // The phone tab bar leads to the account page.
    await page.getByTestId("tabbar").getByRole("link", { name: "Account" }).click();
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByRole("heading", { name: "My quotes" })).toBeVisible();
    await expect(page.getByTestId("saved-quote").first()).toBeVisible();
    await expect(page.getByTestId("account-orders")).toContainText("will appear here");
    await expect(page.getByTestId("account-profile")).toBeVisible();
    // No full GSTIN anywhere on the page.
    expect(await page.locator("main").innerText()).not.toMatch(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/);
    await shot(page, "01-account-kavya", true);
    await page.getByTestId("saved-quote").first().getByRole("button", { name: "Open saved quote" }).click();
    await expect(page.getByTestId("quote-verified")).toBeVisible();

    await page.getByTestId("privacy-link").click();
    await expect(page).toHaveURL(/\/account\/privacy$/);
    await expect(page.getByTestId("consent-save_progress")).toHaveAttribute("aria-checked", "true");
    await shot(page, "02-privacy-center", true);

    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download my data" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe("accel-sathi-my-data.json");
    const text = readFileSync((await download.path())!, "utf8");
    const data = JSON.parse(text);
    expect(data.account.email).toBe("kavya@demo.test");
    expect(data.savedQuotes.length).toBeGreaterThan(0);
    expect(data.consents.length).toBeGreaterThan(0);
    expect(text).not.toContain("pii.invalid");

    await page.getByRole("button", { name: "Delete my account" }).click();
    const confirm = page.getByRole("dialog");
    await expect(confirm).toContainText("cannot be undone");
    await shot(page, "03-delete-confirm");
    await confirm.getByRole("button", { name: "Yes, delete everything" }).click();
    await expect(page.getByTestId("account-deleted")).toContainText("You are signed out");
    await expect(page.getByRole("heading", { name: "Your account is deleted" })).toBeInViewport();
    await shot(page, "04-deleted");
    expect((await sessionCookie(page))?.value ?? "").toBe("");

    await page.goto("/account");
    await expect(page.getByTestId("account-signed-out")).toBeVisible();
    await shot(page, "05-signed-out");
  });

  test("the toggles ask before removing data, work in 3 languages and fit the phone", async ({ page }) => {
    await page.goto("/account/privacy");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await signInOnSheet(page, `e2e-${Date.now()}@demo.test`);

    const analytics = page.getByTestId("consent-analytics");
    await expect(analytics).toHaveAttribute("aria-checked", "false");
    await analytics.click();
    await expect(analytics).toHaveAttribute("aria-checked", "true");

    const saving = page.getByTestId("consent-save_progress");
    await saving.click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText("deleted now");
    await shot(page, "06-switch-off-confirm");
    await sheet.getByRole("button", { name: "Keep it on" }).click();
    await expect(saving).toHaveAttribute("aria-checked", "true");
    await saving.click();
    await page.getByRole("dialog").getByRole("button", { name: "Switch off and delete" }).click();
    await expect(saving).toHaveAttribute("aria-checked", "false");

    for (const [lang, label] of [
      ["hi", "हिन्दी"],
      ["pa", "ਪੰਜਾਬੀ"],
      ["en", "EN"],
    ] as const) {
      await page.getByRole("button", { name: "Open menu" }).click();
      await page.locator("#site-menu").getByRole("button", { name: label }).click();
      await page.getByRole("button", { name: "Close menu" }).click();
      // An untranslated key looks like "account.consentTitle": no space after the dot, lower case next.
      await expect(page.locator("main")).not.toContainText(/(account|signIn|resume)\.[a-z]/);
      if (lang !== "en") await shot(page, `07-privacy-${lang}`, true);
      for (const width of [360, 390]) {
        await page.setViewportSize({ width, height: 844 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${lang} ${width}`).toBe(true);
      }
    }
    for (const el of await page.locator('main [role="switch"], main button, main a').all()) {
      expect((await el.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    }

    await page.goto("/account");
    await expect(page.locator("main")).toContainText("Saved progress is switched off");
    await shot(page, "08-account-saving-off", true);

    // Clean up: this throwaway account deletes itself.
    await page.goto("/account/privacy");
    await page.getByRole("button", { name: "Delete my account" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Yes, delete everything" }).click();
    await expect(page.getByTestId("account-deleted")).toBeVisible();
  });
});
