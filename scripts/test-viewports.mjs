import { chromium } from "playwright";

const viewports = [360, 390, 768, 1280];
const routes = ["/", "/journey", "/whatsapp", "/impact", "/console", "/trust"];
const baseUrl = "http://localhost:3000";

async function test() {
  let browser;
  try {
    browser = await chromium.launch({ channel: "msedge", headless: true });
  } catch {
    browser = await chromium.launch({ channel: "chrome", headless: true });
  }

  let totalFailed = 0;

  for (const route of routes) {
    const url = `${baseUrl}${route}`;
    for (const width of viewports) {
      const page = await browser.newPage({ viewport: { width, height: 800 } });
      const resp = await page.goto(url, { waitUntil: "networkidle" });
      const status = resp.status();
      
      const scrollInfo = await page.evaluate(() => {
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          hasHorizontalScroll: document.documentElement.scrollWidth > window.innerWidth,
        };
      });

      const pass = !scrollInfo.hasHorizontalScroll && status === 200;
      if (!pass) totalFailed++;
      console.log(`[${pass ? "PASS" : "FAIL"}] Route ${route} @ ${width}px (HTTP ${status}): scrollWidth=${scrollInfo.scrollWidth}, innerWidth=${scrollInfo.innerWidth}`);
      await page.close();
    }
  }

  await browser.close();
  if (totalFailed > 0) {
    process.exit(1);
  }
}

test().catch(err => {
  console.error("Test error:", err);
  process.exit(1);
});
