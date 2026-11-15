import { chromium } from "playwright";
import fs from "fs";
import path from "path";

const PORT = 3000;
const BASE_URL = `http://localhost:${PORT}`;
const SCREENSHOT_DIR = path.resolve(process.cwd(), "docs/screenshots");
const ARTIFACT_DIR = "C:/Users/pulki/.gemini/antigravity/brain/dda584b9-17e1-4901-882d-93c9c7c6da96";

if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function checkNoHorizontalScroll(page, stepName, width) {
  const hasOverflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth > document.documentElement.clientWidth;
  });
  console.log(`[E2E] Width ${width}px - ${stepName} horizontal overflow:`, hasOverflow);
  if (hasOverflow) {
    const details = await page.evaluate(() => {
      const docW = document.documentElement.clientWidth;
      const elements = Array.from(document.querySelectorAll("*"));
      const overflowing = elements
        .filter((el) => el.getBoundingClientRect().right > docW + 1)
        .map((el) => ({
          tag: el.tagName,
          id: el.id,
          className: el.className?.toString().slice(0, 50),
          right: Math.round(el.getBoundingClientRect().right),
          width: Math.round(el.getBoundingClientRect().width),
        }))
        .slice(0, 5);
      return { docW, overflowing };
    });
    console.error(`[E2E] Overflow elements for ${stepName}:`, JSON.stringify(details));
    throw new Error(`Horizontal scroll detected on ${stepName} at ${width}px width`);
  }
}

async function copyToArtifacts(filename) {
  const src = path.join(SCREENSHOT_DIR, filename);
  const dest = path.join(ARTIFACT_DIR, filename);
  if (fs.existsSync(src) && fs.existsSync(ARTIFACT_DIR)) {
    fs.copyFileSync(src, dest);
    console.log(`[E2E] Copied ${filename} to artifact directory.`);
  }
}

async function run() {
  console.log("[E2E] Starting Smart KYC Phase P7 Playwright testing...");
  const browser = await chromium.launch({ headless: true });

  try {
    // ─────────────────────────────────────────────────────────────────────────
    // Test 1: Mobile Viewport 360x800 in Hindi (Shop, 2 staff -> KYC)
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- TEST 1: Mobile 360x800 Hindi KYC Walkthrough ---");
    const context = await browser.newContext({
      viewport: { width: 360, height: 800 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    // 1. Navigate to /journey
    page.on("console", (msg) => console.log("PAGE LOG:", msg.text()));
    page.on("pageerror", (err) => console.error("PAGE ERROR:", err));
    page.on("response", async (res) => {
      if (res.url().includes("/api/")) {
        console.log("API RES:", res.url(), res.status());
        try {
          const body = await res.text();
          console.log("API BODY:", body.slice(0, 150));
        } catch {}
      }
    });

    await page.goto(`${BASE_URL}/journey`, { waitUntil: "networkidle" });
    await checkNoHorizontalScroll(page, "Step 1 initial", 360);

    // Switch language to Hindi
    const hiBtn = page.locator("button:visible", { hasText: "हिन्दी" }).first();
    if (await hiBtn.isVisible()) {
      await hiBtn.click();
      await page.waitForTimeout(400);
    }

    // Step 1: Fill GSTIN & Verify
    const gstinInput = page.locator("#gstin-input");
    await gstinInput.fill("03PJNXS4821G1ZB");
    const verifyBtn = page.locator("button:visible", { hasText: /जांचें|Verify/i }).first();
    await verifyBtn.click();
    await page.waitForSelector("text=Saffron Bakers", { timeout: 8000 });

    const confirmBusinessBtn = page.locator("button:visible", { hasText: /हाँ, यह मेरा व्यापार है|Yes, this is my business/i }).first();
    await confirmBusinessBtn.click();
    await page.waitForTimeout(500);

    // Step 2: Sathi advises
    await checkNoHorizontalScroll(page, "Step 2", 360);
    const shopChip = page.locator("button:visible", { hasText: /किराना|Shop|Retail/i }).first();
    if (await shopChip.isVisible()) await shopChip.click();

    const staffChip = page.locator("button:visible", { hasText: /1–2|2/i }).first();
    if (await staffChip.isVisible()) await staffChip.click();

    const calcBtn = page.locator("button:visible", { hasText: /कोटेशन देखें|Calculate Transparent/i }).first();
    await calcBtn.click();
    await page.waitForTimeout(800);

    // Step 3: Quote receipt
    await checkNoHorizontalScroll(page, "Step 3", 360);
    const kycProceedBtn = page.locator("button:visible", { hasText: /Smart KYC/i }).first();
    await kycProceedBtn.click();
    await page.waitForTimeout(600);

    // Step 4: Consent Screen
    await checkNoHorizontalScroll(page, "Step 4 Consent Screen", 360);
    const consentPath = path.join(SCREENSHOT_DIR, "step4_consent_hi_360.png");
    await page.screenshot({ path: consentPath, fullPage: true });
    await copyToArtifacts("step4_consent_hi_360.png");

    // Verify agree button is disabled before checking boxes
    const agreeBtn = page.locator("#btn-agree-consent");
    const isDisabledBefore = await agreeBtn.isDisabled();
    console.log("[E2E] Consent agree button disabled before checkboxes:", isDisabledBefore);
    if (!isDisabledBefore) throw new Error("Agree button should be disabled before checking purposes");

    // Check all 3 consent boxes
    await page.locator("#consent-eligibility").check();
    await page.locator("#consent-delivery").check();
    await page.locator("#consent-regulatory").check();
    await page.waitForTimeout(200);

    const isDisabledAfter = await agreeBtn.isDisabled();
    console.log("[E2E] Consent agree button enabled after checkboxes:", !isDisabledAfter);
    if (isDisabledAfter) throw new Error("Agree button should be enabled after checking all purposes");

    // Click Agree to enter Specimen Workbench
    await agreeBtn.click();
    await page.waitForTimeout(2000); // wait for simulated scanning & evaluation

    const visibleButtons = await page.evaluate(() => {
      return Array.from(document.querySelectorAll("button")).map((b) => b.innerText.slice(0, 30));
    });
    console.log("[E2E] Buttons on page after agree:", visibleButtons);

    // Step 4: Specimen Workbench
    await checkNoHorizontalScroll(page, "Step 4 Specimen Workbench", 360);

    // Test K01: Cancelled GSTIN
    console.log("[E2E] Testing Specimen K01 (Cancelled GST)...");
    const k01Chip = page.locator("button:visible", { hasText: "K01" }).first();
    await k01Chip.click();
    await page.waitForTimeout(900);
    await checkNoHorizontalScroll(page, "Step 4 K01", 360);
    const k01Blocked = await page.locator("text=/रद्द|Cancelled|Paused|GST-Free/i").first().isVisible();
    console.log("[E2E] K01 Cancelled notice visible:", k01Blocked);

    // Test K07: Name discrepancy
    console.log("[E2E] Testing Specimen K07 (Name Discrepancy)...");
    const k07Chip = page.locator("button:visible", { hasText: "K07" }).first();
    await k07Chip.click();
    await page.waitForTimeout(900);
    await checkNoHorizontalScroll(page, "Step 4 K07", 360);
    const k07Review = await page.locator("text=/2 घंटे|Human review|समीक्षा/i").first().isVisible();
    console.log("[E2E] K07 Human review notice visible:", k07Review);

    // Test K03: Clean / Verified Golden Path
    console.log("[E2E] Testing Specimen K03 (Clean / Verified)...");
    const k03Chip = page.locator("button:visible", { hasText: "K03" }).first();
    await k03Chip.click();
    await page.waitForTimeout(900);
    await checkNoHorizontalScroll(page, "Step 4 K03", 360);

    const kycVerifiedPath = path.join(SCREENSHOT_DIR, "step4_kyc_verified_hi_360.png");
    await page.screenshot({ path: kycVerifiedPath, fullPage: true });
    await copyToArtifacts("step4_kyc_verified_hi_360.png");

    // Test Thumbnail Inspection Modal
    console.log("[E2E] Testing Document Thumbnail inspection...");
    const firstThumb = page.locator("button:has(img)").first();
    if (await firstThumb.isVisible()) {
      await firstThumb.click();
      await page.waitForTimeout(400);
      const closePreviewBtn = page.locator("button:visible", { hasText: /Close Preview/i });
      if (await closePreviewBtn.isVisible()) {
        await closePreviewBtn.click();
        await page.waitForTimeout(200);
      }
    }

    // Test Aadhaar e-Sign modal
    console.log("[E2E] Testing Aadhaar e-Sign simulation...");
    const esignBtn = page.locator("button:visible", { hasText: /आधार ई-हस्ताक्षर|Aadhaar e-Sign/i }).first();
    await esignBtn.click();
    await page.waitForTimeout(400);

    // Type name in e-sign modal
    const esignInput = page.locator('input[placeholder*="नाम"], input[placeholder*="name"]');
    await esignInput.fill("Joseph Singh");
    await page.locator('input[type="checkbox"]').last().check();
    await page.waitForTimeout(200);

    const submitEsignBtn = page.locator("button:visible", { hasText: /हस्ताक्षर करें|Sign Application/i }).first();
    await submitEsignBtn.click();
    await page.waitForTimeout(400);

    const esignDonePath = path.join(SCREENSHOT_DIR, "step4_esign_completed_hi_360.png");
    await page.screenshot({ path: esignDonePath, fullPage: true });
    await copyToArtifacts("step4_esign_completed_hi_360.png");

    // Proceed to Step 5
    console.log("[E2E] Proceeding to Step 5...");
    const proceedStep5Btn = page.locator("#btn-proceed-step5");
    await proceedStep5Btn.click();
    await page.waitForTimeout(500);

    await checkNoHorizontalScroll(page, "Step 5 Order Confirmation", 360);
    const step5Path = path.join(SCREENSHOT_DIR, "step5_completed_hi_360.png");
    await page.screenshot({ path: step5Path, fullPage: true });
    await copyToArtifacts("step5_completed_hi_360.png");

    // Test Back button from Step 5 to Step 4
    console.log("[E2E] Testing Back navigation Step 5 -> Step 4...");
    const backToStep4Btn = page.locator("button:visible", { hasText: /Back to Smart KYC/i });
    await backToStep4Btn.click();
    await page.waitForTimeout(400);

    // Verify Step 4 state is preserved
    const isStep4Preserved = await page.locator("text=/Automated Verification Rules|स्वचालित ओसीआर/i").first().isVisible();
    console.log("[E2E] State preserved returning to Step 4:", isStep4Preserved);
    if (!isStep4Preserved) throw new Error("Step 4 state was not preserved after back navigation");

    await context.close();

    // ─────────────────────────────────────────────────────────────────────────
    // Test 2: Mobile Viewport 390x844 (iPhone 12/13/14) in English
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- TEST 2: Mobile 390x844 English KYC Walkthrough ---");
    const context390 = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
    });
    const page390 = await context390.newPage();

    await page390.goto(`${BASE_URL}/journey`, { waitUntil: "networkidle" });
    await checkNoHorizontalScroll(page390, "Step 1 390px", 390);

    // Skip GSTIN
    const skip390 = page390.locator("button:visible", { hasText: /नहीं है|I don't have/i }).first();
    await skip390.click();
    await page390.waitForTimeout(400);

    // Click Continue to Advisor
    const continueAdvisor = page390.locator("button:visible", { hasText: /Continue to Advisor|सलाहकार पर आगे बढ़ें/i }).first();
    if (await continueAdvisor.isVisible()) {
      await continueAdvisor.click();
      await page390.waitForTimeout(400);
    }

    // Step 2 submit
    const calc390 = page390.locator("button:visible", { hasText: /कोटेशन देखें|Calculate Transparent/i }).first();
    await calc390.scrollIntoViewIfNeeded();
    await calc390.click();
    await page390.waitForTimeout(600);

    // Step 3 proceed
    const kyc390 = page390.locator("button:visible", { hasText: /Smart KYC/i }).first();
    await kyc390.click();
    await page390.waitForTimeout(600);

    // Step 4 consent
    await page390.locator("#consent-eligibility").check();
    await page390.locator("#consent-delivery").check();
    await page390.locator("#consent-regulatory").check();
    await page390.locator("#btn-agree-consent").click();
    await page390.waitForTimeout(1000);

    await checkNoHorizontalScroll(page390, "Step 4 Workbench 390px", 390);
    const kyc390Path = path.join(SCREENSHOT_DIR, "step4_kyc_workbench_390.png");
    await page390.screenshot({ path: kyc390Path, fullPage: true });
    await copyToArtifacts("step4_kyc_workbench_390.png");

    await context390.close();

    console.log("\n==========================================");
    console.log("Playwright E2E Smart KYC (Phase P7): ALL PASS!");
    console.log("==========================================\n");
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error("[E2E FAILED]:", err);
  process.exit(1);
});
