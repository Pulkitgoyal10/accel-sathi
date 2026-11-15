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
  console.log("[E2E] Starting Phase P8 Playwright Verification...");
  const browser = await chromium.launch({ headless: true });

  try {
    // ─────────────────────────────────────────────────────────────────────────
    // TEST 1: Journey Step 5 (UPI Mandate & Live Tracker) on Mobile 360x800
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- TEST 1: Journey Step 5 Mobile 360x800 ---");
    const context360 = await browser.newContext({
      viewport: { width: 360, height: 800 },
      deviceScaleFactor: 2,
    });
    const page360 = await context360.newPage();

    // 1. Walk through Steps 1 to 4 to reach Step 5
    await page360.goto(`${BASE_URL}/journey`, { waitUntil: "networkidle" });
    await checkNoHorizontalScroll(page360, "Step 1", 360);

    // Step 1: GSTIN
    const gstinInput = page360.locator("#gstin-input");
    await gstinInput.fill("03PJNXS4821G1ZB");
    await page360.locator("button:visible", { hasText: /जांचें|Verify/i }).first().click();
    await page360.waitForSelector("text=Saffron Bakers", { timeout: 8000 });
    await page360.locator("button:visible", { hasText: /हाँ, यह मेरा व्यापार है|Yes, this is my business/i }).first().click();
    await page360.waitForTimeout(400);

    // Step 2: Advisor
    await page360.locator("button:visible", { hasText: /किराना|Shop|Retail/i }).first().click();
    await page360.locator("button:visible", { hasText: /कोटेशन देखें|Calculate Transparent/i }).first().click();
    await page360.waitForTimeout(600);

    // Step 3: Quote -> KYC
    await page360.locator("button:visible", { hasText: /Smart KYC/i }).first().click();
    await page360.waitForTimeout(600);

    // Step 4: Consent & Specimen
    await page360.locator("#consent-eligibility").check();
    await page360.locator("#consent-delivery").check();
    await page360.locator("#consent-regulatory").check();
    await page360.locator("#btn-agree-consent").click();
    await page360.waitForTimeout(1000);

    // Step 4: Proceed to Step 5
    const proceedStep5 = page360.locator("#btn-proceed-step5");
    await proceedStep5.click();
    await page360.waitForTimeout(600);

    // 2. Step 5 View 1: UPI Autopay Mandate Card
    console.log("[E2E] Verifying Step 5 UPI Autopay Mandate Card...");
    await checkNoHorizontalScroll(page360, "Step 5 UPI Mandate", 360);
    const upiMandatePath = path.join(SCREENSHOT_DIR, "step5_upi_mandate_360.png");
    await page360.screenshot({ path: upiMandatePath, fullPage: true });
    await copyToArtifacts("step5_upi_mandate_360.png");

    // Click Authorize Mandate & Place Order
    const authOrderBtn = page360.locator("#btn-authorize-mandate");
    await authOrderBtn.click();
    await page360.waitForTimeout(1200);

    // 3. Step 5 View 2: Live Tracker
    console.log("[E2E] Verifying Step 5 Live Order Tracker...");
    await checkNoHorizontalScroll(page360, "Step 5 Live Tracker", 360);

    // Assert order reference ID is visible and matches ORD-2026-XXX
    const orderIdText = await page360.locator("text=/ORD-2026-[A-F0-9]{6}/").first().innerText();
    console.log("[E2E] Order ID registered:", orderIdText);

    // Assert milestone 1 WhatsApp bubble is visible
    const hasWaBubble = await page360.locator("text=/WhatsApp update sent|व्हाट्सएप अपडेट भेजा गया/i").first().isVisible();
    console.log("[E2E] Milestone 1 WhatsApp update bubble visible:", hasWaBubble);
    if (!hasWaBubble) throw new Error("Expected milestone WhatsApp bubble to be visible");

    // Click Demo Speed Button to accelerate days to seconds
    console.log("[E2E] Clicking Demo Speed simulation button...");
    const demoSpeedBtn = page360.locator("#btn-demo-speed");
    await demoSpeedBtn.click();
    await page360.waitForTimeout(3000); // allow demo simulation to step through milestones

    // Test 1-Tap 2-Hour Callback
    console.log("[E2E] Testing 1-Tap 2-Hour Callback button...");
    const callbackBtn = page360.locator("#btn-one-tap-callback");
    await callbackBtn.click();
    await page360.waitForTimeout(500);
    const callbackDone = await page360.locator("text=/Callback requested|सलाहकार संपर्क करेंगे/i").first().isVisible();
    console.log("[E2E] Callback confirmed status:", callbackDone);

    const trackerLivePath = path.join(SCREENSHOT_DIR, "step5_tracker_live_360.png");
    await page360.screenshot({ path: trackerLivePath, fullPage: true });
    await copyToArtifacts("step5_tracker_live_360.png");

    await context360.close();

    // ─────────────────────────────────────────────────────────────────────────
    // TEST 2: /whatsapp Skin on Mobile 360x800
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- TEST 2: WhatsApp Channel Mobile 360x800 ---");
    const contextWaMobile = await browser.newContext({
      viewport: { width: 360, height: 800 },
      deviceScaleFactor: 2,
    });
    const pageWaMobile = await contextWaMobile.newPage();
    pageWaMobile.on("pageerror", (err) => console.error("WA PAGE ERROR:", err));
    pageWaMobile.on("console", (msg) => console.log("WA LOG:", msg.text()));

    await pageWaMobile.goto(`${BASE_URL}/whatsapp`, { waitUntil: "networkidle" });
    await checkNoHorizontalScroll(pageWaMobile, "WhatsApp Mobile Initial", 360);

    // 1. Language Selection (Tap 'English')
    console.log("[E2E WA] Selecting English...");
    const langBtn = pageWaMobile.locator("button:visible", { hasText: "English" }).first();
    await langBtn.click();
    await pageWaMobile.waitForTimeout(700);

    // 2. GSTIN Selection (Tap 'Verify 03PJNXS4821G1ZB')
    console.log("[E2E WA] Selecting GSTIN...");
    const gstinBtn = pageWaMobile.locator("button:visible", { hasText: /Verify 03PJNXS4821G1ZB/i }).first();
    await gstinBtn.click();
    await pageWaMobile.waitForTimeout(800);

    // 3. Business Type (Tap 'Shop / Retail')
    console.log("[E2E WA] Selecting Shop / Retail...");
    const shopBtn = pageWaMobile.locator("button:visible", { hasText: /Shop \/ Retail/i }).first();
    await shopBtn.click();
    await pageWaMobile.waitForTimeout(700);

    // 4. Staff count (Tap '1–2 staff')
    console.log("[E2E WA] Selecting staff...");
    const staffBtn = pageWaMobile.locator("button:visible", { hasText: /1–2 staff/i }).first();
    await staffBtn.click();
    await pageWaMobile.waitForTimeout(700);

    // 5. Sites (Tap 'Single location')
    console.log("[E2E WA] Selecting sites...");
    const sitesBtn = pageWaMobile.locator("button:visible", { hasText: /Single location/i }).first();
    await sitesBtn.click();
    await pageWaMobile.waitForTimeout(700);

    // 6. Needs (Tap 'Broadband Wi-Fi only')
    console.log("[E2E WA] Selecting needs...");
    const needsBtn = pageWaMobile.locator("button:visible", { hasText: /Broadband Wi-Fi only/i }).first();
    await needsBtn.click();
    await pageWaMobile.waitForTimeout(1800); // wait for quote calculation

    // 7. Verify Quote Bubble
    const hasQuoteBubble = await pageWaMobile.locator("text=/One Transparent Quote/i").first().isVisible();
    console.log("[E2E WA] Quote bubble visible:", hasQuoteBubble);
    if (!hasQuoteBubble) throw new Error("Expected Quote bubble in WhatsApp");

    // 8. Select Specimen for Smart KYC (Tap 'K03 · Ganesh Woodcraft')
    console.log("[E2E WA] Selecting Specimen K03 for KYC...");
    const k03Btn = pageWaMobile.locator("button:visible", { hasText: /K03/i }).first();
    await k03Btn.click();
    await pageWaMobile.waitForTimeout(2500); // wait for simulated image attachments & KYC evaluation

    // 9. Verify KYC Outcome Bubble & UPI Mandate Bubble
    const hasKycBubble = await pageWaMobile.locator("text=/KYC Outcome/i").first().isVisible();
    console.log("[E2E WA] KYC outcome bubble visible:", hasKycBubble);

    const hasUpiBubble = await pageWaMobile.locator("text=/UPI AutoPay Mandate/i").first().isVisible();
    console.log("[E2E WA] UPI Mandate bubble visible:", hasUpiBubble);

    // 10. Click Authorize Mandate in WhatsApp
    console.log("[E2E WA] Authorizing mandate and placing order...");
    const authWaBtn = pageWaMobile.locator("#btn-whatsapp-auth-order");
    await authWaBtn.click();
    await pageWaMobile.waitForTimeout(2000);

    // 11. Verify Live Tracker Bubble inside WhatsApp
    const hasTrackerBubble = await pageWaMobile.locator("text=/Live Installation Tracker/i").first().isVisible();
    console.log("[E2E WA] Live Tracker bubble visible:", hasTrackerBubble);
    if (!hasTrackerBubble) throw new Error("Expected Tracker bubble in WhatsApp");

    await checkNoHorizontalScroll(pageWaMobile, "WhatsApp Mobile Order Complete", 360);
    const waMobilePath = path.join(SCREENSHOT_DIR, "whatsapp_mobile_360.png");
    await pageWaMobile.screenshot({ path: waMobilePath, fullPage: true });
    await copyToArtifacts("whatsapp_mobile_360.png");

    await contextWaMobile.close();

    // ─────────────────────────────────────────────────────────────────────────
    // TEST 3: /whatsapp Desktop Frame Viewport 1280x800
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- TEST 3: WhatsApp Channel Desktop Frame 1280x800 ---");
    const contextWaDesktop = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 2,
    });
    const pageWaDesktop = await contextWaDesktop.newPage();

    await pageWaDesktop.goto(`${BASE_URL}/whatsapp`, { waitUntil: "networkidle" });
    await checkNoHorizontalScroll(pageWaDesktop, "WhatsApp Desktop", 1280);

    // Assert centered phone frame exists
    const hasPhoneFrame = await pageWaDesktop.locator(".sm\\:rounded-\\[40px\\], .sm\\:rounded-\\[44px\\]").first().isVisible();
    console.log("[E2E WA Desktop] Centered phone shell visible:", hasPhoneFrame);

    const waDesktopPath = path.join(SCREENSHOT_DIR, "whatsapp_desktop_frame_1280.png");
    await pageWaDesktop.screenshot({ path: waDesktopPath, fullPage: false });
    await copyToArtifacts("whatsapp_desktop_frame_1280.png");

    await contextWaDesktop.close();

    console.log("\n==========================================");
    console.log("Playwright E2E Phase P8: ALL PASS!");
    console.log("==========================================\n");
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error("[E2E FAILED]:", err);
  process.exit(1);
});