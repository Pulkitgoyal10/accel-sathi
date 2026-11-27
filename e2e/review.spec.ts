import { test, expect } from "@playwright/test";

// V7b, on the seeded dev data. It approves one ordinary seeded case (not the demo persona's, which
// is kept open for the live demo).

test.describe("V7b: KYC review queue", () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${Math.floor(10 + Math.random() * 200)}` });
  });

  test("a guest sees no cases; the reviewer approves one and the count drops; /trust reports the chain @smoke", async ({ page }) => {
    await page.goto("/console");
    const queue = page.getByTestId("review-queue");
    await expect(page.getByTestId("review-locked")).toBeVisible({ timeout: 20000 });
    await expect(queue.getByTestId("review-case")).toHaveCount(0);

    await queue.getByRole("button", { name: "Sign in as reviewer" }).click();
    const sheet = page.getByTestId("signin-sheet");
    await sheet.getByLabel("Email address").fill("arjun@demo.test");
    await sheet.getByRole("checkbox").check();
    await sheet.getByRole("button", { name: "Send code" }).click();
    await sheet.getByLabel(/code/i).fill("246810");
    await sheet.getByRole("button", { name: /verify/i }).click();
    await sheet.getByRole("button", { name: "Done" }).click();

    const count = page.getByTestId("review-count");
    await expect(count).toBeVisible({ timeout: 20000 });
    const before = Number(await count.innerText());
    expect(before).toBeGreaterThan(0);
    await queue.scrollIntoViewIfNeeded();
    await page.screenshot({ path: "docs/v2/screens/V7b/01-queue.png" });

    const persona = queue.getByTestId("review-case-persona");
    if (await persona.count()) {
      await persona.click();
      await expect(queue.getByTestId("review-detail")).toContainText("Why it is here", { timeout: 20000 });
      await queue.getByTestId("review-detail").scrollIntoViewIfNeeded();
      await page.screenshot({ path: "docs/v2/screens/V7b/02-persona-case.png" });
      await persona.click();
    }

    await queue.getByTestId("review-case").first().click();
    await queue.getByTestId("review-detail").getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("review-message")).toHaveText("Case approved.", { timeout: 20000 });
    await expect(count).toHaveText(String(before - 1));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    await page.goto("/trust#audit-chain");
    const chain = page.getByTestId("audit-chain");
    await expect(chain).toContainText("Audit chain intact", { timeout: 20000 });
    await chain.scrollIntoViewIfNeeded();
    await chain.screenshot({ path: "docs/v2/screens/V7b/03-trust-chain.png" });
  });
});
