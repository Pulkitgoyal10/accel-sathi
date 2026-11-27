import { expect, test } from "@playwright/test";

// V10a, on the seeded dev data. It only looks: the actions are covered by tests/server/consoleOps.test.ts.

test.describe("V10a: console operations", () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${Math.floor(10 + Math.random() * 200)}` });
  });

  test("a guest sees no operations data; the reviewer gets tiles and five tabs @smoke", async ({ page }) => {
    await page.goto("/console");
    await expect(page.getByTestId("review-locked")).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId("ops-dashboard")).toHaveCount(0);

    await page.getByTestId("review-queue").getByRole("button", { name: "Sign in as reviewer" }).click();
    const sheet = page.getByTestId("signin-sheet");
    await sheet.getByLabel("Email address").fill("arjun@demo.test");
    await sheet.getByRole("checkbox").check();
    await sheet.getByRole("button", { name: "Send code" }).click();
    await sheet.getByLabel(/code/i).fill("246810");
    await sheet.getByRole("button", { name: /verify/i }).click();
    await sheet.getByRole("button", { name: "Done" }).click();

    const ops = page.getByTestId("ops-dashboard");
    await expect(ops).toBeVisible({ timeout: 20000 });
    await expect(ops.getByTestId("kpi-orders")).toContainText(/\d/);
    const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    await ops.getByRole("tab", { name: "Orders" }).click();
    await expect(ops.getByTestId("ops-order").first()).toBeVisible();
    await ops.scrollIntoViewIfNeeded();
    await page.screenshot({ path: "docs/v2/screens/V10/console-orders.png" });
    await fits();

    await ops.getByRole("tab", { name: "Payments" }).click();
    await expect(ops.getByTestId("ops-failure").first()).toBeVisible();
    await page.screenshot({ path: "docs/v2/screens/V10/console-payments.png" });
    await fits();

    await ops.getByRole("tab", { name: "Hand-offs" }).click();
    await expect(ops.getByTestId("ops-handoff").first()).toBeVisible();
    await fits();

    await ops.getByRole("tab", { name: "Demand" }).click();
    await expect(ops.getByText("Most ordered products")).toBeVisible();
    await fits();

    const { default: AxeBuilder } = await import("@axe-core/playwright");
    const result = await new AxeBuilder({ page }).include('[data-testid="ops-dashboard"]').analyze();
    expect(result.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  });
});
