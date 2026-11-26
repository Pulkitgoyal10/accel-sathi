import { test, expect, type Page } from "@playwright/test";

/**
 * V3a: guest by default; save a quote by signing in. Needs a build, the dev database (seeded) and
 * OTP_MODE=demo. Each run uses one of Ramesh's 5 codes per 15 minutes.
 */
const SHOTS = process.env.SCREENSHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.waitForTimeout(600); // let the drawer finish sliding
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
const sessionCookie = async (page: Page) =>
  (await page.context().cookies()).find((c) => c.name.endsWith("session_token"));

async function openQuote(page: Page) {
  await page.locator("button", { hasText: "I don't have a GSTIN" }).click();
  await page.locator("button", { hasText: "Continue to Advisor" }).click();
  await page.locator("button", { hasText: "Calculate Transparent Quote" }).click();
  await expect(page.getByTestId("monthly-total")).toBeVisible({ timeout: 30000 });
}

test.describe("V3a: accounts", () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${Math.floor(10 + Math.random() * 200)}` });
  });

  test("a page load creates no session; the first journey tap creates an anonymous one @smoke", async ({ page }) => {
    const authCalls: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/auth/")) authCalls.push(r.url());
    });
    await page.goto("/journey");
    await expect(page.locator("button", { hasText: "I don't have a GSTIN" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await sessionCookie(page)).toBeUndefined();
    expect(authCalls).toEqual([]);

    await page.locator("button", { hasText: "I don't have a GSTIN" }).click();
    await expect.poll(async () => (await sessionCookie(page))?.value ?? "").not.toBe("");
    const cookie = (await sessionCookie(page))!;
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", secure: true });
  });

  test("quote → Save → ramesh@demo.test → 246810 → signed in, quote still on screen @smoke", async ({ page }) => {
    const urls: string[] = [];
    page.on("request", (r) => urls.push(r.url()));
    await page.goto("/journey");
    await openQuote(page);
    const total = await page.getByTestId("monthly-total").textContent();
    await expect.poll(async () => (await sessionCookie(page))?.value ?? "").not.toBe("");
    const guestToken = (await sessionCookie(page))!.value;
    await shot(page, "01-quote-save-card");

    await page.getByTestId("save-progress").getByRole("button", { name: "Save" }).click();
    const sheet = page.getByTestId("signin-sheet");
    await expect(sheet.getByRole("button", { name: "Continue as guest" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Send code" })).toBeDisabled();
    await sheet.getByLabel("Email address").fill("ramesh@demo.test");
    await sheet.getByRole("checkbox").check();
    await shot(page, "02-sheet-email");
    await sheet.getByRole("button", { name: "Send code" }).click();

    await expect(sheet.getByTestId("demo-code")).toContainText("Simulated — demo code");
    await expect(sheet.getByTestId("demo-code")).toContainText("246810");
    await expect(sheet.getByRole("button", { name: "Continue as guest" })).toBeVisible();
    await sheet.getByLabel("6-digit code").fill("000000");
    await sheet.getByRole("button", { name: "Verify and sign in" }).click();
    await expect(sheet.getByRole("alert")).toContainText("not right");
    await shot(page, "03-sheet-code-error");
    await sheet.getByLabel("6-digit code").fill("246810");
    await sheet.getByRole("button", { name: "Verify and sign in" }).click();

    await expect(sheet).toContainText("Signed in as Ramesh Kumar");
    await expect(sheet).toContainText("saved to your account");
    await shot(page, "04-sheet-done");
    await sheet.getByRole("button", { name: "Done" }).click();

    await expect(page.getByTestId("save-progress")).toContainText("Signed in as Ramesh Kumar");
    await expect(page.getByTestId("monthly-total")).toHaveText(total!);
    expect((await sessionCookie(page))!.value).not.toBe(guestToken);
    expect(urls.filter((u) => /ramesh|246810/i.test(u))).toEqual([]);
    await shot(page, "05-signed-in-quote");

    await page.reload();
    await expect(page.getByTestId("save-progress")).toContainText("Signed in as Ramesh Kumar");
    await page.getByTestId("save-progress").getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByTestId("save-progress").getByRole("button", { name: "Save", exact: true })).toBeVisible();
  });

  for (const [lang, label, save, guest] of [
    ["hi", "हिन्दी", "सेव करें", "मेहमान के रूप में आगे बढ़ें"],
    ["pa", "ਪੰਜਾਬੀ", "ਸੇਵ ਕਰੋ", "ਮਹਿਮਾਨ ਵਜੋਂ ਅੱਗੇ ਵਧੋ"],
  ] as const) {
    test(`the sheet reads in ${lang}, and "continue as guest" keeps the quote`, async ({ page }) => {
      await page.goto("/journey");
      await openQuote(page);
      await page.getByRole("button", { name: "Open menu" }).click();
      await page.locator("#site-menu").getByRole("button", { name: label }).click();
      await page.getByRole("button", { name: "Close menu" }).click();
      await page.getByTestId("save-progress").getByRole("button", { name: save }).click();
      const sheet = page.getByTestId("signin-sheet");
      await expect(sheet.getByRole("button", { name: guest })).toBeVisible();
      await expect(sheet).not.toContainText("signIn.");
      await shot(page, `06-sheet-${lang}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await sheet.getByRole("button", { name: guest }).click();
      await expect(sheet).toBeHidden();
      await expect(page.getByTestId("monthly-total")).toBeVisible();
    });
  }
});
