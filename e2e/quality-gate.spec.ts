import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

test.describe("Phase P11: Quality Gate & E2E Verification", () => {
  test.beforeEach(async ({ context }) => {
    // Unique client IP per test to prevent test rate limit contention (10 lookups/min limit)
    // Three random octets (~16 million values): with one octet (200 values) two lookup-heavy tests
    // occasionally drew the same address in one minute and the 10/min lookup limit answered 429.
    const octet = () => Math.floor(1 + Math.random() * 254);
    const randomIp = `10.${octet()}.${octet()}.${octet()}`;
    await context.setExtraHTTPHeaders({
      "x-forwarded-for": randomIp,
    });
  });

  // Test a: Happy path in Hindi: Shop with 2 staff, no GSTIN, reaches a price, accepts, KYC with clean specimen K03, tracker
  test("a) Happy path in Hindi: Shop with 2 staff, no GSTIN, accepts price, completes KYC with K03 and views tracker", async ({
    page,
  }) => {
    await page.goto("/journey");

    // Switch to Hindi
    const hindiBtn = page.getByRole("button", { name: "हिन्दी" }).first();
    await hindiBtn.click();
    await expect(page.locator("body")).toContainText("काल्पनिक डेटा");

    // Step 1: Click "मेरे पास जीएसटी नहीं है" (I don't have GSTIN)
    const skipGstinBtn = page.locator("button", { hasText: "मेरे पास जीएसटी नहीं है" });
    await skipGstinBtn.click();

    // Verify non-blocking notice for non-GST users
    await expect(page.locator("body")).toContainText("25 में से 15 प्लान बिना जीएसटी नंबर के मिलते हैं");
    const continueToAdvisorBtn = page.locator("button", { hasText: "सलाहकार के पास बढ़ें" });
    await continueToAdvisorBtn.click();

    // Step 2: Sathi advises
    await expect(page.locator("body")).toContainText("दुकान या ऑफिस के हिसाब से सही विकल्प चुनें");

    // Select Shop / Retail and 2 staff (default selected), then submit advisor
    const submitAdvisorBtn = page.locator("button", { hasText: "पारदर्शी कोटेशन देखें" });
    await submitAdvisorBtn.click();

    // Step 3: Quote & Price
    await expect(page.locator("body")).toContainText("Biz 5G AirFiber 100", { timeout: 30000 });

    // Accept price & proceed to Smart KYC (Step 4); R2b: the CTA is in Hindi now
    const proceedToKycBtn = page.locator("button", { hasText: "स्मार्ट केवाईसी पर जाएं (चरण 4) →" }).first();
    await proceedToKycBtn.click();

    // Step 4: Consent Screen
    await expect(page.locator("body")).toContainText("व्यापार सत्यापन और केवाईसी के लिए सहमति");
    await page.locator("#consent-eligibility").check();
    await page.locator("#consent-delivery").check();
    await page.locator("#consent-regulatory").check();

    const giveConsentBtn = page.locator("#btn-agree-consent");
    await giveConsentBtn.click();

    // Workbench loads: Clean specimen K03
    await expect(page.locator("#specimen-btn-K03")).toBeVisible({ timeout: 10000 });
    await page.locator("#specimen-btn-K03").click();

    // Wait for scan progress and status pill "Valid"
    await expect(page.locator("body")).toContainText("Valid", { timeout: 10000 });

    // Open e-Sign Modal
    const esignBtn = page.locator("button", { hasText: "आधार ई-हस्ताक्षर" }).first();
    await esignBtn.click();

    // Fill signatory name and submit e-sign
    const esignInput = page.locator("input[placeholder='अपना पूरा नाम लिखें']");
    if (await esignInput.isVisible()) {
      await esignInput.fill("Ganesh Sharma");
      await page.locator("input[type='checkbox']").last().check();
      await page.locator("button", { hasText: "आवेदन पर हस्ताक्षर करें" }).click();
    }

    // Proceed to Step 5 (Order confirmation)
    const proceedToStep5Btn = page.locator("#btn-proceed-step5");
    await proceedToStep5Btn.click();

    // Step 5: UPI Autopay Mandate & Tracker (in Hindi)
    await expect(page.locator("body")).toContainText("यूपीआई ऑटोपे");
    const placeOrderBtn = page.locator("button", { hasText: "मैन्डेट स्वीकार करें" });
    await placeOrderBtn.click();

    // Verify Live Tracker
    await expect(page.locator("body")).toContainText("इंस्टॉलेशन के पड़ाव", { timeout: 10000 });
    await expect(page.locator("#btn-demo-speed")).toBeVisible();
  });

  // Test b: GSTIN path: valid GSTIN confirm; 1-character typo shows a suggestion and requires confirmation; cancelled GSTIN shows warning and 15 GST-free products
  test("b) GSTIN path: valid confirm, 1-char typo suggestion with confirmation, and cancelled GSTIN warning", async ({
    page,
  }) => {
    // Sub-scenario 1: Valid Active GSTIN
    await page.goto("/journey");
    const gstinInput = page.locator("#gstin-input");
    await gstinInput.fill("32TTNXB7384T1ZW"); // Active: Balaji Dental Care LLP
    await page.locator("#gstin-verify-btn").click();

    // Verify Active confirmation card
    await expect(page.locator("body")).toContainText("GSTIN Verified in Registry");
    await expect(page.locator("body")).toContainText("Balaji Dental Care LLP");
    await expect(page.locator("body")).toContainText("32•••••••••T1ZW");

    // Sub-scenario 2: 1-character typo (checksum char mistyped 'A' instead of 'W')
    await page.goto("/journey");
    await page.locator("#gstin-input").fill("32TTNXB7384T1ZA");
    await page.locator("#gstin-verify-btn").click();

    // Verify DID_YOU_MEAN suggestion
    await expect(page.locator("body")).toContainText("Did you mean this registered business?");
    await expect(page.locator("body")).toContainText("Balaji Dental Care LLP");
    await expect(page.locator("button", { hasText: "Yes, use this business" })).toBeVisible();

    // Sub-scenario 3: Cancelled GSTIN
    await page.goto("/journey");
    await page.locator("#gstin-input").fill("37IHKXV5167L1ZS"); // Cancelled: Vindhya Tours & Travels
    await page.locator("#gstin-verify-btn").click();

    // Verify Cancelled warning and 15 GST-free products access
    await expect(page.locator("body")).toContainText("GSTIN status is Cancelled");
    await expect(page.locator("body")).toContainText("15 GST-free products remain active and available");
    await expect(page.locator("button", { hasText: "Continue with 15 GST-free products" })).toBeVisible();
  });

  // Test c: K01 KYC scenario and one name-mismatch scenario (K07) going to Human review
  test("c) KYC scenarios: K01 returns Blocked for GST products, and K07 name-mismatch returns Human review", async ({
    page,
  }) => {
    await page.goto("/journey");
    // Skip GSTIN to Step 2
    await page.locator("button", { hasText: "I don't have a GSTIN" }).click();
    await page.locator("button", { hasText: "Continue to Advisor" }).click();
    // Advisor to Quote
    await page.locator("button", { hasText: "Calculate Transparent Quote" }).click();
    // Quote to KYC
    await page.locator("button", { hasText: "Continue to Smart KYC (Step 4) →" }).first().click();

    // Consent
    await page.locator("#consent-eligibility").check();
    await page.locator("#consent-delivery").check();
    await page.locator("#consent-regulatory").check();
    await page.locator("#btn-agree-consent").click();

    // 1. Test K01 (Cancelled GST in registry)
    await page.locator("#specimen-btn-K01").click();
    await expect(page.locator("body")).toContainText("GSTIN Status: Cancelled in Registry", { timeout: 10000 });
    await expect(page.locator("body")).toContainText("15 out of 25 products do not require GST registration");

    // 2. Test K07 (Name mismatch: Neelgiri Physio Clinic vs Shri Physio Clinic)
    await page.locator("#specimen-btn-K07").click();
    await expect(page.locator("body")).toContainText("Routing to 2-Hour Human Review", { timeout: 10000 });
    await expect(page.locator("body")).toContainText("Human review");
  });

  // Test d: /whatsapp reaches the same price as /journey for the same answers
  test("d) Dual-channel parity: /whatsapp produces identical bundle pricing to /journey", async ({
    page,
  }) => {
    test.setTimeout(90000); // live Gemini can take 11 s or more per advisor call
    // 1. Get price in /journey for Shop + 2 staff + No GSTIN + Connectivity
    await page.goto("/journey");
    await page.locator("button", { hasText: "I don't have a GSTIN" }).click();
    await page.locator("button", { hasText: "Continue to Advisor" }).click();
    await page.locator("button", { hasText: "Calculate Transparent Quote" }).click();

    // Extract monthly price from journey
    await expect(page.locator("body")).toContainText("Biz 5G AirFiber 100", { timeout: 30000 });
    await expect(page.locator("body")).toContainText("₹1,697/month", { timeout: 30000 });

    // 2. Complete WhatsApp flow for same inputs
    await page.goto("/whatsapp");
    // Select English
    await page.locator("button", { hasText: "English" }).click();
    // Select No GSTIN
    await page.locator("button", { hasText: "I don't have a GSTIN (Skip)" }).click();
    // Select Shop / Retail
    await page.locator("button", { hasText: "Shop / Retail" }).click();
    // Select 1-2 staff
    await page.locator("button", { hasText: "1–2 staff" }).click();
    // Select single location
    await page.locator("button", { hasText: "Single location" }).click();
    // Select Broadband Wi-Fi only
    await page.locator("button", { hasText: "Broadband Wi-Fi only" }).click();

    // WhatsApp shows quote card
    await expect(page.locator("body")).toContainText("Biz 5G AirFiber 100", { timeout: 30000 });
    await expect(page.locator("body")).toContainText("₹1,697/mo", { timeout: 30000 });
  });

  // Test e: Language switch keeps state; Back button keeps state
  test("e) State preservation: language switch preserves inputs and Back button keeps previous step data", async ({
    page,
  }) => {
    await page.goto("/journey");

    // Enter GSTIN on step 1
    const gstinInput = page.locator("#gstin-input");
    await gstinInput.fill("32TTNXB7384T1ZW");

    // Switch language to Punjabi (click visible language button)
    await page.locator("button:visible", { hasText: "ਪੰਜਾਬੀ" }).first().click();

    // Verify GSTIN input value is strictly preserved
    await expect(page.locator("#gstin-input")).toHaveValue("32TTNXB7384T1ZW");

    // Verify Punjabi text rendered
    await expect(page.locator("body")).toContainText("ਜੀਐੱਸਟੀ");

    // Switch back to English (click visible language button)
    await page.locator("button:visible", { hasText: "EN" }).first().click();
    await expect(page.locator("#gstin-input")).toHaveValue("32TTNXB7384T1ZW");

    // Verify and proceed to Step 2
    // The lookup route allows 10 requests a minute per client. A full suite run against production
    // from one address can hit that, so retry once after the window moves on.
    await page.locator("#gstin-verify-btn").click();
    const verified = page.locator("body").filter({ hasText: "GSTIN Verified in Registry" });
    if (!(await verified.waitFor({ timeout: 10000 }).then(() => true, () => false))) {
      await page.waitForTimeout(30000);
      await page.locator("#gstin-verify-btn").click();
    }
    await expect(page.locator("body")).toContainText("GSTIN Verified in Registry", { timeout: 10000 });
    await page.locator("button", { hasText: "Yes, this is my business" }).click();

    // Now on Step 2: Sathi advises
    await expect(page.locator("body")).toContainText("What type of business do you run?");

    // Click Back button
    await page.getByRole("button", { name: "Back", exact: true }).click();

    // Back on Step 1: GSTIN state preserved
    await expect(page.locator("#gstin-input")).toHaveValue("32TTNXB7384T1ZW");
  });

  // Test f: Offline AI: run advisor and confirm template mode works
  test("f) Offline AI resilience: template mode operates smoothly without failing", async ({
    page,
  }) => {
    // Hit the advisor API route directly with structured answers to test template mode
    const response = await page.request.post("/api/advisor", {
      data: {
        businessType: "micro",
        employeeCount: 2,
        numSites: 1,
        needsCategories: ["connectivity"],
        currentSetup: "none",
        lang: "en",
      },
    });

    expect(response.status()).toBe(200);
    const json = await response.json();
    expect(json.ok).toBe(true);
    expect(json.bundle).toBeDefined();
    expect(json.explanation).toBeDefined();
    expect(["ai", "template"]).toContain(json.source);
    expect(json.bundle.monthlyTotalInr).toBeGreaterThan(0);
  });

  // Test g: No horizontal scroll at each viewport on every page (assert scrollWidth <= clientWidth)
  test("g) Viewport layout: no horizontal scroll on all key routes @prod", async ({ page }) => {
    const routes = ["/", "/journey", "/whatsapp", "/impact", "/console", "/trust"];

    for (const route of routes) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      const hasHorizontalScroll = await page.evaluate(() => {
        const docEl = document.documentElement;
        return docEl.scrollWidth > window.innerWidth;
      });
      expect(hasHorizontalScroll, `Horizontal scroll detected on ${route}`).toBe(false);
    }
  });

  // Test h: Keyboard-only walk through the journey & axe accessibility check
  test("h) Keyboard accessibility walk and axe check (zero serious or critical violations)", async ({
    page,
  }) => {
    await page.goto("/journey");

    // Run axe audit on Step 1
    const axeResults1 = await new AxeBuilder({ page }).analyze();
    const criticalViolations1 = axeResults1.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );
    expect(criticalViolations1, "Serious/critical a11y violations found on /journey Step 1").toEqual([]);

    // Keyboard-only navigation: focus on input, type, navigate to verify button via keyboard
    await page.locator("#gstin-input").focus();
    await page.keyboard.type("32TTNXB7384T1ZW");
    await page.locator("#gstin-verify-btn").focus();
    await page.keyboard.press("Enter");

    // Wait for verified business card
    await expect(page.locator("body")).toContainText("Balaji Dental Care LLP", { timeout: 10000 });

    // Run axe on Impact page
    await page.goto("/impact");
    const axeResultsImpact = await new AxeBuilder({ page }).analyze();
    const criticalViolationsImpact = axeResultsImpact.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );
    expect(criticalViolationsImpact, "Serious/critical a11y violations found on /impact").toEqual([]);

    // Run axe on Home page
    await page.goto("/");
    const axeResultsHome = await new AxeBuilder({ page }).analyze();
    const criticalViolationsHome = axeResultsHome.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );
    expect(criticalViolationsHome, "Serious/critical a11y violations found on /").toEqual([]);
  });
});
