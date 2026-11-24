import { test, expect, type Page } from "@playwright/test";

async function openKiranaQuote(page: Page) {
  await page.goto("/journey");
  await page.locator("button", { hasText: "I don't have a GSTIN" }).click();
  await page.locator("button", { hasText: "Continue to Advisor" }).click();
  await page.locator("button", { hasText: "Calculate Transparent Quote" }).click();
  await expect(page.locator("body")).toContainText("Biz 5G AirFiber 100", { timeout: 30000 });
}

/** Edits the token's payload to ₹1 and keeps the signature: what a tamperer can do. */
function tamperToRupee1(token: string): string {
  const [h, p, s] = token.split(".");
  const claims = JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
  claims.monthlyTotalInr = 1;
  return [h, Buffer.from(JSON.stringify(claims)).toString("base64url"), s].join(".");
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe("R5: verifiable receipt", () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${Math.floor(10 + Math.random() * 200)}` });
  });

  test("S3 → Verify this price → three green pills and the same total @prod", async ({ page, context }) => {
    await openKiranaQuote(page);
    const link = page.getByTestId("verify-link");
    await expect(link).toBeVisible();
    await expect(page.getByTestId("verify-qr")).toBeVisible();
    const href = await link.getAttribute("href");
    expect(href).toMatch(/^\/verify#t=[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(href).not.toContain("?");
    const qrSrc = await page.getByTestId("verify-qr").getAttribute("src");
    expect(qrSrc?.startsWith("data:image/png;base64,")).toBe(true);
    const s3Total = await page.getByTestId("monthly-total").textContent();

    const [verifyPage] = await Promise.all([context.waitForEvent("page"), link.click()]);
    await verifyPage.waitForLoadState();
    // The token never reaches the server in the page request (fragment only).
    expect(new URL(verifyPage.url()).search).toBe("");

    for (const id of ["pill-genuine", "pill-recomputed", "pill-matches"]) {
      await expect(verifyPage.getByTestId(id)).toHaveAttribute("data-state", "pass", { timeout: 15000 });
    }
    await expect(verifyPage.getByTestId("verify-result")).toHaveAttribute("data-code", "VERIFIED");
    await expect(verifyPage.getByTestId("verify-total")).toHaveText(s3Total ?? "");
    await expect(verifyPage.getByTestId("verify-rules").locator("a").first()).toHaveAttribute("href", /^\/trust#rule/);
    await noHorizontalScroll(verifyPage);
    await verifyPage.close();
  });

  test("a tampered ₹1 link shows Not genuine and no items", async ({ page }) => {
    await openKiranaQuote(page);
    const href = (await page.getByTestId("verify-link").getAttribute("href"))!;
    const token = href.split("#t=")[1];
    await page.goto(`/verify#t=${tamperToRupee1(token)}`);
    await expect(page.getByTestId("pill-genuine")).toHaveAttribute("data-state", "fail", { timeout: 15000 });
    await expect(page.getByTestId("pill-recomputed")).toHaveAttribute("data-state", "fail");
    await expect(page.getByTestId("pill-matches")).toHaveAttribute("data-state", "fail");
    await expect(page.getByTestId("verify-result")).toHaveAttribute("data-code", "TOKEN_INVALID");
    await expect(page.locator('[data-testid^="verify-item-"]')).toHaveCount(0);
    await expect(page.getByTestId("verify-total")).toHaveCount(0);
  });

  test("/verify with no token shows the empty state and accepts a pasted link", async ({ page }) => {
    await page.goto("/verify");
    await expect(page.getByTestId("verify-empty")).toBeVisible();
    await noHorizontalScroll(page);
    await page.getByTestId("verify-input").fill("http://localhost:3000/verify#t=aaaa.bbbb.cccc-not-a-real-token");
    await page.getByTestId("verify-button").click();
    await expect(page.getByTestId("pill-genuine")).toHaveAttribute("data-state", "fail", { timeout: 15000 });
  });
});
