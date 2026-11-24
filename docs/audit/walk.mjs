// Throwaway audit walk (Round 2). Not part of the test suite.
// Usage: start the app (next start -p 3100), then: node docs/audit/walk.mjs
// Screenshots go to docs/audit/screens/, metrics to docs/audit/walk-metrics.json.
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://localhost:3100";
if (!/^http:\/\/localhost(:\d+)?$/.test(BASE)) throw new Error("Audit walk runs against localhost only.");
const OUT = path.resolve(process.env.WALK_OUT || "docs/audit/screens");
const WIDTH = Number(process.env.WALK_WIDTH || 390);
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const metrics = {};

async function newPage(ipSuffix) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: 844 },
    isMobile: true,
    hasTouch: true,
    extraHTTPHeaders: { "x-forwarded-for": `203.0.113.${ipSuffix}` },
  });
  return context.newPage();
}

async function shot(page, name) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  const smallTargets = await page.evaluate(() =>
    [...document.querySelectorAll("button, a, input, select, [role=button]")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && (r.height < 44 || r.width < 44);
      }).length
  );
  return { name, horizontalOverflow: overflow, tapTargetsUnder44px: smallTargets };
}

// ── Static pages ─────────────────────────────────────────────
{
  const page = await newPage(10);
  const pages = ["/", "/browse", "/impact", "/console", "/trust", "/docs/api", "/whatsapp", "/prototype", "/does-not-exist"];
  metrics.pages = [];
  for (const p of pages) {
    await page.goto(BASE + p, { waitUntil: "networkidle" });
    metrics.pages.push(await shot(page, `page${p === "/" ? "-home" : p.replace(/\//g, "-")}`));
  }
  await page.context().close();
}

// ── Journey 1: Hindi kirana, no GSTIN ────────────────────────
{
  const page = await newPage(20);
  let taps = 0;
  const tap = async (loc) => { await loc.click(); taps++; };
  const steps = [];
  const t0 = Date.now();
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  steps.push(await shot(page, "hi-00-landing"));
  await tap(page.locator('a[href="/journey"]:visible').first());
  await page.waitForURL("**/journey");
  await tap(page.getByRole("button", { name: "हिन्दी" }).first());
  steps.push(await shot(page, "hi-01-s1-gstin"));
  await tap(page.locator("button", { hasText: "मेरे पास जीएसटी नहीं है" }));
  steps.push(await shot(page, "hi-02-s1-no-gstin"));
  await tap(page.locator("button", { hasText: "सलाहकार के पास बढ़ें" }));
  steps.push(await shot(page, "hi-03-s2-advisor"));
  await tap(page.locator("button", { hasText: "पारदर्शी कोटेशन देखें" }));
  await page.locator("body").getByText("Biz 5G AirFiber 100").first().waitFor({ timeout: 30000 });
  const msToQuote = Date.now() - t0;
  metrics.hindiKirana = { tapsToQuote: taps, msToQuote };
  steps.push(await shot(page, "hi-04-s3-quote"));
  const why = page.locator("button, summary", { hasText: /Why this one|यही क्यों|क्यों/ }).first();
  if (await why.count()) { await why.click(); steps.push(await shot(page, "hi-05-s3-why-this-one")); }
  await page.locator("button:visible", { hasText: "स्मार्ट केवाईसी पर जाएं (चरण 4) →" }).first().click();
  steps.push(await shot(page, "hi-06-s4-consent"));
  await page.locator("#consent-eligibility").check();
  await page.locator("#consent-delivery").check();
  await page.locator("#consent-regulatory").check();
  await page.locator("#btn-agree-consent").click();
  await page.locator("#specimen-btn-K03").waitFor({ timeout: 10000 });
  steps.push(await shot(page, "hi-07-s4-workbench"));
  await page.locator("#specimen-btn-K03").click();
  await page.locator("body").getByText("Valid").first().waitFor({ timeout: 10000 });
  steps.push(await shot(page, "hi-08-s4-k03-valid"));
  await page.locator("button", { hasText: "आधार ई-हस्ताक्षर" }).first().click();
  const esign = page.locator("input[placeholder='अपना पूरा नाम लिखें']");
  if (await esign.isVisible()) {
    await esign.fill("Demo Owner");
    await page.locator("input[type='checkbox']").last().check();
    steps.push(await shot(page, "hi-09-s4-esign"));
    await page.locator("button", { hasText: "आवेदन पर हस्ताक्षर करें" }).click();
  }
  await page.locator("#btn-proceed-step5").click();
  steps.push(await shot(page, "hi-10-s5-mandate"));
  await page.locator("button", { hasText: "मैन्डेट स्वीकार करें" }).click();
  await page.locator("body").getByText("इंस्टॉलेशन के पड़ाव").first().waitFor({ timeout: 10000 });
  steps.push(await shot(page, "hi-11-s5-tracker"));
  metrics.hindiKirana.screens = steps;
  await page.context().close();
}

// ── Journey 2: English clinic, active GSTIN ──────────────────
{
  const page = await newPage(30);
  let taps = 0;
  const tap = async (loc) => { await loc.click(); taps++; };
  const steps = [];
  const t0 = Date.now();
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await tap(page.locator('a[href="/journey"]:visible').first());
  await page.waitForURL("**/journey");
  await tap(page.locator("#gstin-input"));
  await page.locator("#gstin-input").fill("32TTNXB7384T1ZW");
  await tap(page.locator("#gstin-verify-btn"));
  await page.locator("body").getByText("Balaji Dental Care LLP").first().waitFor();
  steps.push(await shot(page, "en-01-s1-gstin-verified"));
  await tap(page.locator("button", { hasText: "Yes, this is my business" }));
  steps.push(await shot(page, "en-02-s2-advisor"));
  await tap(page.locator("button", { hasText: "Professional Office / CA / Clinic / Agency" }));
  await tap(page.locator("button", { hasText: "3–5 staff" }));
  steps.push(await shot(page, "en-03-s2-filled"));
  await tap(page.locator("button", { hasText: "Calculate Transparent Quote" }));
  await page.locator("body").getByText("Biz Fibre 100").first().waitFor({ timeout: 30000 });
  metrics.englishClinic = { tapsToQuote: taps, msToQuote: Date.now() - t0, typedChars: 15 };
  steps.push(await shot(page, "en-04-s3-quote"));
  await page.locator("button", { hasText: "Continue to Smart KYC (Step 4) →" }).first().click();
  await page.locator("#consent-eligibility").check();
  await page.locator("#consent-delivery").check();
  await page.locator("#consent-regulatory").check();
  await page.locator("#btn-agree-consent").click();
  await page.locator("#specimen-btn-K07").click();
  await page.locator("body").getByText("Human review").first().waitFor({ timeout: 10000 });
  steps.push(await shot(page, "en-05-s4-k07-human-review"));
  await page.locator("#specimen-btn-K01").click();
  await page.waitForTimeout(1500);
  steps.push(await shot(page, "en-06-s4-k01-cancelled"));
  metrics.englishClinic.screens = steps;
  await page.context().close();
}

await browser.close();
const METRICS = process.env.WALK_OUT ? path.join(OUT, "walk-metrics.json") : path.resolve("docs/audit/walk-metrics.json");
fs.writeFileSync(METRICS, JSON.stringify(metrics, null, 2));
console.log(JSON.stringify({ hindiKirana: { taps: metrics.hindiKirana.tapsToQuote, ms: metrics.hindiKirana.msToQuote }, englishClinic: { taps: metrics.englishClinic.tapsToQuote, ms: metrics.englishClinic.msToQuote } }));
