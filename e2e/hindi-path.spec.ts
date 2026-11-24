import { test, expect, type Page } from "@playwright/test";

// R2b: in Hindi mode the demo path (S2, S3, S4) shows no English copy from these components.
const ENGLISH_LEFTOVERS = [
  "1–2 staff",
  "Restaurant / Cafe / Food",
  "Your Recommended Sathi Bundle",
  "One Transparent Price",
  "Continue to Smart KYC",
  "Annual Savings",
];

async function expectNoEnglishLeftovers(page: Page, screenName: string) {
  const text = await page.locator("body").innerText();
  for (const s of ENGLISH_LEFTOVERS) {
    expect(text.includes(s), `${screenName} still shows "${s}"`).toBe(false);
  }
}

test.describe("R2b Hindi demo path (kirana)", () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${Math.floor(10 + Math.random() * 200)}` });
  });

  test("S2, S3 and S4 are in Hindi", async ({ page }) => {
    await page.goto("/journey");
    await page.getByRole("button", { name: "हिन्दी" }).first().click();
    await expect(page.locator("body")).toContainText("काल्पनिक डेटा");

    await page.locator("button", { hasText: "मेरे पास जीएसटी नहीं है" }).click();
    await page.locator("button", { hasText: "सलाहकार के पास बढ़ें" }).click();

    // S2: chips and sub-headings
    await expect(page.locator("body")).toContainText("1–2 कर्मचारी");
    await expect(page.locator("body")).toContainText("रेस्टोरेंट / कैफ़े / खाना");
    await expectNoEnglishLeftovers(page, "S2");

    await page.locator("button", { hasText: "पारदर्शी कोटेशन देखें" }).click();

    // S3: headings, yearly badge, CTA
    await expect(page.getByTestId("monthly-total")).toBeVisible({ timeout: 30000 });
    await expect(page.locator("body")).toContainText("साथी का सुझाया हुआ आपका बंडल");
    await expect(page.locator("body")).toContainText("एक साफ़ कीमत (जीएसटी अलग)");
    await page.locator("label", { hasText: "सालाना भुगतान करें" }).locator('input[type="checkbox"]').check();
    await expect(page.locator("body")).toContainText("सालाना");
    await expectNoEnglishLeftovers(page, "S3");

    await page.locator("button:visible", { hasText: "स्मार्ट केवाईसी पर जाएं (चरण 4) →" }).first().click();

    // S4: consent purpose titles
    await expect(page.locator("body")).toContainText("व्यापार सत्यापन और केवाईसी के लिए सहमति");
    await expect(page.locator("body")).toContainText("उद्देश्य 1: टेलीकॉम पात्रता और पहचान जाँच");
    await expectNoEnglishLeftovers(page, "S4");
  });
});
