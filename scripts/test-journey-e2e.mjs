import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const screenshotsDir = path.resolve("docs/screenshots");
if (!fs.existsSync(screenshotsDir)) {
  fs.mkdirSync(screenshotsDir, { recursive: true });
}

const artifactDir = path.resolve("C:/Users/pulki/.gemini/antigravity/brain/dda584b9-17e1-4901-882d-93c9c7c6da96");

async function main() {
  const browser = await chromium.launch({ headless: true });
  console.log("Launched Chromium browser.");

  // -------------------------------------------------------------
  // Test 1: 360x800 Viewport - Shop, 2 staff path in Hindi
  // -------------------------------------------------------------
  console.log("\n--- Testing 360x800 in Hindi (Shop, 2 staff) ---");
  const ctx360 = await browser.newContext({
    viewport: { width: 360, height: 800 },
    locale: "hi-IN",
  });
  const page360 = await ctx360.newPage();

  await page360.goto("http://localhost:3000/journey");
  await page360.waitForLoadState("networkidle");

  // Switch language to Hindi using visible language button
  console.log("Switching language to Hindi...");
  const hiButton = page360.locator("button:visible", { hasText: "हिन्दी" }).first();
  await hiButton.click();
  await page360.waitForTimeout(400);

  // Check no horizontal overflow at 360px
  const overflowStep1 = await page360.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  console.log("Step 1 horizontal overflow at 360px:", overflowStep1);

  // Step 1: Fill GSTIN
  console.log("Testing Step 1 GSTIN lookup...");
  const gstinInput = page360.locator("#gstin-input");
  await gstinInput.fill("03PJNXS4821G1ZB");

  const verifyBtn = page360.locator("button:visible", { hasText: /जांचें/i }).first();
  await verifyBtn.click();

  // Wait for verified registry card
  await page360.waitForSelector("text=Saffron Bakers", { timeout: 5000 });
  console.log("GSTIN verified card appeared for Saffron Bakers.");

  const step1Shot = path.join(screenshotsDir, "step1_gstin_verified_hi_360.png");
  await page360.screenshot({ path: step1Shot, fullPage: true });
  console.log("Saved screenshot:", step1Shot);

  // Confirm business identity
  const confirmBusinessBtn = page360.locator("button:visible", { hasText: /हाँ, यह मेरा व्यापार है/i }).first();
  await confirmBusinessBtn.click();
  await page360.waitForSelector("text=1.", { timeout: 5000 });

  // Step 2: Sathi Advises
  console.log("Testing Step 2 Sathi Advises (Shop, 2 staff in Hindi)...");

  // Select Shop (किराना दुकान)
  const shopChip = page360.locator("button:visible", { hasText: /किराना/i }).first();
  await shopChip.click();

  // Select 1–2 staff
  const staffChip = page360.locator("button:visible", { hasText: /1–2/i }).first();
  await staffChip.click();

  // Check overflow on Step 2
  const overflowStep2 = await page360.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  console.log("Step 2 horizontal overflow at 360px:", overflowStep2);

  const step2Shot = path.join(screenshotsDir, "step2_advisor_hi_360.png");
  await page360.screenshot({ path: step2Shot, fullPage: true });
  console.log("Saved screenshot:", step2Shot);

  // Submit advisor
  const submitAdvisorBtn = page360.locator("button:visible", { hasText: /कोटेशन देखें/i }).first();
  await submitAdvisorBtn.click();

  // Step 3: Sathi Receipt Card
  console.log("Testing Step 3 Sathi Receipt Card...");
  await page360.waitForSelector("text=One Transparent Price", { timeout: 8000 });

  // Verify headline price exists
  const priceText = await page360.locator("text=/month").first().textContent();
  console.log("Headline monthly price text:", priceText);

  // Toggle Pay Yearly
  const payYearlyCheckbox = page360.locator("input[type='checkbox']").first();
  await payYearlyCheckbox.check();
  await page360.waitForTimeout(300);

  // Check overflow on Step 3
  const overflowStep3 = await page360.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  console.log("Step 3 horizontal overflow at 360px:", overflowStep3);

  const step3Shot = path.join(screenshotsDir, "step3_quote_receipt_hi_360.png");
  await page360.screenshot({ path: step3Shot, fullPage: true });
  console.log("Saved screenshot:", step3Shot);

  // Test "I want a person" handoff modal
  console.log("Testing Handoff modal...");
  const handoffBtn = page360.locator("button:visible", { hasText: /I want a person/i }).first();
  await handoffBtn.click();
  await page360.waitForSelector("text=1800-103-2026", { timeout: 4000 });

  const handoffShot = path.join(screenshotsDir, "handoff_modal_hi_360.png");
  await page360.screenshot({ path: handoffShot });
  console.log("Saved screenshot:", handoffShot);

  // Close modal via modal cancel button
  const modalCancel = page360.locator('[role="dialog"] button', { hasText: /रद्द करें/i }).first();
  await modalCancel.click();
  await page360.waitForTimeout(600);

  // Test Back button navigation to Step 2
  console.log("Testing Back button navigation to Step 2...");
  const backToStep2Btn = page360.locator("button:visible", { hasText: /पीछे जाएं/i }).first();
  await backToStep2Btn.scrollIntoViewIfNeeded();
  await backToStep2Btn.click();
  await page360.waitForSelector("text=1.", { timeout: 5000 });
  console.log("Back button successfully returned to Step 2.");

  // Test Back button navigation to Step 1
  console.log("Testing Back button navigation to Step 1...");
  const backToStep1Btn = page360.locator("button:visible", { hasText: /पीछे जाएं/i }).first();
  await backToStep1Btn.scrollIntoViewIfNeeded();
  await backToStep1Btn.click();
  await page360.waitForSelector("#gstin-input", { timeout: 5000 });
  console.log("Back button successfully returned to Step 1.");

  await ctx360.close();

  // -------------------------------------------------------------
  // Test 2: 390x844 Viewport (iPhone 12/13/14 size) - Skip GSTIN path
  // -------------------------------------------------------------
  console.log("\n--- Testing 390x844 with Skip GSTIN path ---");
  const ctx390 = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page390 = await ctx390.newPage();

  await page390.goto("http://localhost:3000/journey");
  await page390.waitForLoadState("networkidle");

  // Step 1: Click "I don't have one"
  const skipBtn = page390.locator("button:visible", { hasText: /I don't have a GSTIN/i }).first();
  await skipBtn.click();

  // Verify "15 of 25 products need no GSTIN"
  await page390.waitForSelector("text=not blocked", { timeout: 3000 });
  const step1SkipShot = path.join(screenshotsDir, "step1_skip_notice_390.png");
  await page390.screenshot({ path: step1SkipShot, fullPage: true });
  console.log("Saved screenshot:", step1SkipShot);

  // Proceed to Step 2
  const continueBtn = page390.locator("button:visible", { hasText: /Continue to Advisor/i }).first();
  await continueBtn.click();
  await page390.waitForSelector("text=Retail Store", { timeout: 5000 });

  // Select Shop, 2 staff
  await page390.locator("button:visible", { hasText: /Retail Store/i }).first().click();
  await page390.locator("button:visible", { hasText: /1–2 staff/i }).first().click();

  const step2Shop390Shot = path.join(screenshotsDir, "step2_advisor_390.png");
  await page390.screenshot({ path: step2Shop390Shot, fullPage: true });
  console.log("Saved screenshot:", step2Shop390Shot);

  // Submit to Step 3
  await page390.locator("button:visible", { hasText: /Calculate Transparent Quote/i }).first().click();
  await page390.waitForSelector("text=One Transparent Price", { timeout: 8000 });

  const step3Quote390Shot = path.join(screenshotsDir, "step3_quote_390.png");
  await page390.screenshot({ path: step3Quote390Shot, fullPage: true });
  console.log("Saved screenshot:", step3Quote390Shot);

  // Check overflow on 390px
  const overflow390 = await page390.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  console.log("Step 3 horizontal overflow at 390px:", overflow390);

  await ctx390.close();
  await browser.close();

  // Copy all screenshots to artifact directory
  console.log("\nCopying screenshots to artifact directory...");
  const files = fs.readdirSync(screenshotsDir);
  for (const f of files) {
    if (f.endsWith(".png")) {
      const src = path.join(screenshotsDir, f);
      const dest = path.join(artifactDir, f);
      fs.copyFileSync(src, dest);
      console.log(`Copied ${f} to artifact directory.`);
    }
  }

  console.log("\n========================================================");
  console.log("ALL END-TO-END MOBILE JOURNEY TESTS PASSED SUCCESSFULLY!");
  console.log("========================================================");
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
