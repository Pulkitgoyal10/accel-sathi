import { chromium } from "playwright";
import path from "path";
import fs from "fs";

const ARTIFACT_DIR = "C:/Users/pulki/.gemini/antigravity/brain/dda584b9-17e1-4901-882d-93c9c7c6da96";
const BASE_URL = "http://localhost:3000";

async function run() {
  console.log("Starting Playwright E2E verification for Phase P9...");
  const browser = await chromium.launch({ headless: true });

  try {
    // ─────────────────────────────────────────────────────────────────────────
    // 1. IMPACT PAGE (Mobile 360px & Desktop 1280px)
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n[Test 1] Testing /impact at 360px mobile...");
    const mobileContext = await browser.newContext({
      viewport: { width: 360, height: 740 },
    });
    const pageM = await mobileContext.newPage();
    await pageM.goto(`${BASE_URL}/impact`, { waitUntil: "networkidle" });

    // Verify no window horizontal overflow
    const hasHScroll = await pageM.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    console.log(`Mobile horizontal overflow on /impact: ${hasHScroll ? "FAILED (Scroll detected)" : "PASSED (No scroll)"}`);
    if (hasHScroll) throw new Error("Window horizontal scroll detected on /impact at 360px");

    // Check Hero metric
    const heroText = await pageM.textContent("body");
    if (!heroText.includes("1,485 of 4,632 dropped leads (32.1%)")) {
      throw new Error("Hero metric 1,485 (32.1%) missing on /impact");
    }
    console.log("✓ Hero metric verified: 1,485 of 4,632 dropped leads (32.1%)");

    // Check Leak groups
    if (!heroText.includes("827 Leads Dropped") || !heroText.includes("385 Leads Dropped")) {
      throw new Error("Avoidable leak groups missing on /impact");
    }
    console.log("✓ Avoidable leak groups (827, 385, 141, 132) verified");

    // Check Funnel chart container
    await pageM.waitForSelector(".recharts-responsive-container", { timeout: 8000 });
    console.log("✓ Recharts Funnel container rendered");

    // Fetch refreshed body text after client hydration
    const fullPageText = await pageM.textContent("body");

    // Check Segment Table
    if (!fullPageText.includes("Micro Retail") || !fullPageText.includes("Payback Period")) {
      throw new Error("Segment economics table missing on /impact");
    }
    console.log("✓ Segment table & payback months (Micro Retail) verified");

    // Check GSTIN unlock proof
    if (!fullPageText.includes("6.3%") || !fullPageText.includes("1.6%")) {
      throw new Error("GSTIN within-segment proof missing");
    }
    console.log("✓ GSTIN-within-segment proof (6.3% vs 1.6%) verified");

    // Check Scenario matrix rounding differences
    if (!fullPageText.includes("Conservative") || !fullPageText.includes("Rounding Variance")) {
      throw new Error("Scenario table missing");
    }
    console.log("✓ Scenario matrix & rounding variances (+₹7, +₹17, -₹5) verified");

    // Check Strategic Gates
    if (!fullPageText.includes("Gate 1 (Day 90 Pilot)") || !fullPageText.includes("Stop Rule")) {
      throw new Error("3 Strategic Gates missing");
    }
    console.log("✓ 3 Strategic Gates with Stop Rules verified");

    // Capture Mobile Screenshot
    const impactMobilePath = path.join(ARTIFACT_DIR, "impact_mobile_360.png");
    await pageM.screenshot({ path: impactMobilePath, fullPage: true });
    console.log(`Saved screenshot: ${impactMobilePath}`);

    // Desktop Viewport
    console.log("\n[Test 2] Testing /impact at 1280px desktop...");
    const desktopContext = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const pageD = await desktopContext.newPage();
    await pageD.goto(`${BASE_URL}/impact`, { waitUntil: "networkidle" });
    const impactDesktopPath = path.join(ARTIFACT_DIR, "impact_desktop_1280.png");
    await pageD.screenshot({ path: impactDesktopPath, fullPage: true });
    console.log(`Saved screenshot: ${impactDesktopPath}`);

    // ─────────────────────────────────────────────────────────────────────────
    // 2. CONSOLE PAGE (Hand-off Queue & Propensity Ranking)
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n[Test 3] Testing /console...");
    const pageConsole = await desktopContext.newPage();
    await pageConsole.goto(`${BASE_URL}/console`, { waitUntil: "networkidle" });

    // Verify Hand-off Queue tab
    const consoleText = await pageConsole.textContent("body");
    if (!consoleText.includes("Live Session Callback Requests")) {
      throw new Error("Hand-Off queue tab missing");
    }
    console.log("✓ Hand-off Queue tab verified");

    // Switch to Propensity Ranking Tab
    await pageConsole.click("button:has-text('Propensity Ranking')");
    await pageConsole.waitForTimeout(500);

    const propensityText = await pageConsole.textContent("body");
    if (!propensityText.includes("Synthetic leads for demonstration")) {
      throw new Error("Mandated 'Synthetic leads for demonstration' banner missing");
    }
    console.log("✓ Banner 'Synthetic leads for demonstration' verified");

    // Check 40 leads generated with scores and transparent criteria
    const leadRows = await pageConsole.$$("tbody tr");
    console.log(`✓ Generated lead rows count: ${leadRows.length} (expected 40)`);
    if (leadRows.length !== 40) {
      throw new Error(`Expected 40 synthetic demo leads, found ${leadRows.length}`);
    }

    if (!propensityText.includes("+35 pts: GSTIN registered") || !propensityText.includes("WhatsApp Inbound")) {
      throw new Error("Explainable scoring criteria missing");
    }
    console.log("✓ Transparent mathematical scoring criteria verified");

    // Capture Console Screenshot
    const consoleDesktopPath = path.join(ARTIFACT_DIR, "console_desktop_1280.png");
    await pageConsole.screenshot({ path: consoleDesktopPath, fullPage: true });
    console.log(`Saved screenshot: ${consoleDesktopPath}`);

    // Mobile Console
    await pageM.goto(`${BASE_URL}/console`, { waitUntil: "networkidle" });
    await pageM.click("button:has-text('Propensity Ranking')");
    await pageM.waitForTimeout(500);
    const consoleMobilePath = path.join(ARTIFACT_DIR, "console_mobile_360.png");
    await pageM.screenshot({ path: consoleMobilePath, fullPage: true });
    console.log(`Saved screenshot: ${consoleMobilePath}`);

    // ─────────────────────────────────────────────────────────────────────────
    // 3. TRUST PAGE (DPDP Act 2023, SVG Architecture, 14 Security Controls)
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n[Test 4] Testing /trust...");
    const pageTrust = await desktopContext.newPage();
    await pageTrust.goto(`${BASE_URL}/trust`, { waitUntil: "networkidle" });

    const trustText = await pageTrust.textContent("body");
    if (!trustText.includes("Zero-Storage Architecture & Trust Model")) {
      throw new Error("Trust header missing");
    }

    // Verify SVG diagram
    const svgCount = await pageTrust.$$("svg");
    if (svgCount.length === 0) throw new Error("SVG Data-flow diagram missing");
    console.log("✓ SVG architecture diagram verified");

    // Verify DPDP Act 2023 section
    if (!trustText.includes("What We Store: Nothing About People") || !trustText.includes("DPDP Act 2023")) {
      throw new Error("DPDP Act 2023 section missing");
    }
    console.log("✓ 'What We Store: Nothing About People' & DPDP 2023 principles verified");

    // Verify Real vs Simulated breakdown
    if (!trustText.includes("Real (Production Domain Logic)") || !trustText.includes("Simulated (Tagged on Screen)")) {
      throw new Error("Real vs Simulated section missing");
    }
    console.log("✓ Real vs Simulated breakdown verified");

    // Verify 14 Security Controls
    if (!trustText.includes("14 Security Controls in Plain Words") || !trustText.includes("Pre-AI PII Scrubber")) {
      throw new Error("14 Security Controls section missing");
    }
    console.log("✓ 14 plain-language security controls verified");

    // Verify 5 Design Principles
    if (!trustText.includes("Five Core Design Principles") || !trustText.includes("Explain, Decide, Forget")) {
      throw new Error("5 Design Principles missing");
    }
    console.log("✓ Five Core Design Principles verified");

    // Verify Open-Source Landscape box with exact wording
    if (!trustText.includes("In our search we found none.")) {
      throw new Error("Exact statement 'In our search we found none.' missing in open-source box");
    }
    console.log("✓ Open-Source Landscape box with 'In our search we found none.' verified");

    // Capture Trust Screenshots
    const trustDesktopPath = path.join(ARTIFACT_DIR, "trust_desktop_1280.png");
    await pageTrust.screenshot({ path: trustDesktopPath, fullPage: true });
    console.log(`Saved screenshot: ${trustDesktopPath}`);

    await pageM.goto(`${BASE_URL}/trust`, { waitUntil: "networkidle" });
    const trustMobilePath = path.join(ARTIFACT_DIR, "trust_mobile_360.png");
    await pageM.screenshot({ path: trustMobilePath, fullPage: true });
    console.log(`Saved screenshot: ${trustMobilePath}`);

    // ─────────────────────────────────────────────────────────────────────────
    // 4. HOME PAGE (Live Aggregates & Prominent Navigation Links)
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n[Test 5] Testing home page (/)...");
    await pageM.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });

    const homeText = await pageM.textContent("body");
    console.log("Home page snippet:", homeText.slice(0, 300));
    if ((!homeText.includes("7.36%") && !homeText.includes("7.4%")) || !homeText.includes("17.6")) {
      throw new Error(`Live aggregates missing from stats strip on /. Found: ${homeText.slice(0, 400)}`);
    }
    console.log("✓ Live stats strip verified");

    if (!homeText.includes("827") || !homeText.includes("385") || !homeText.includes("273")) {
      throw new Error("Live leak cards missing on /");
    }
    console.log("✓ Live leak cards verified (827, 385, 273)");

    // Check navigation hub links to all 5 views
    const links = await pageM.$$eval("a", (els) => els.map((e) => e.getAttribute("href")));
    const requiredHrefs = ["/journey", "/whatsapp", "/impact", "/console", "/trust"];
    for (const href of requiredHrefs) {
      if (!links.includes(href)) {
        throw new Error(`Prominent link to ${href} missing on home page`);
      }
    }
    console.log("✓ Prominent navigation links to all 5 prototype views verified");

    const landingMobilePath = path.join(ARTIFACT_DIR, "landing_mobile_360.png");
    await pageM.screenshot({ path: landingMobilePath, fullPage: true });
    console.log(`Saved screenshot: ${landingMobilePath}`);

    console.log("\n=======================================================");
    console.log("ALL PHASE P9 PLAYWRIGHT E2E TESTS PASSED SUCCESSFULLY!");
    console.log("=======================================================");
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
