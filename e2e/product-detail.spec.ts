import { test, expect, type Page } from "@playwright/test";

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const photoLoaded = (page: Page) =>
  expect
    .poll(() => page.getByTestId("gallery").locator("img").first().evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
    .toBe(true);

test.describe("V2c: /products/[id]", () => {
  test("shows gallery, price, verdict, specs, FAQ, reviews and bought-together @smoke @prod", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto("/products/P04");
    await expect(page.getByRole("heading", { level: 1, name: "Biz 5G AirFiber 100" })).toBeVisible();
    await photoLoaded(page);
    await expect(page.getByTestId("pdp-price")).toHaveText("₹999");
    await expect(page.getByTestId("verdict")).toHaveAttribute("data-status", "works");
    await expect(page.getByTestId("verdict")).toContainText("GSTIN is optional");
    await expect(page.getByTestId("pdp-install")).toContainText("2 to 5 days (estimate)");
    await expect(page.getByRole("heading", { name: "Specifications" })).toBeVisible();
    await expect(page.getByTestId("reviews")).toContainText("Sample reviews (demo)");
    expect(await page.getByTestId("companion").count()).toBeGreaterThan(0);

    const question = page.locator("h3 button").first();
    await expect(question).toHaveAttribute("aria-expanded", "false");
    await question.click();
    await expect(question).toHaveAttribute("aria-expanded", "true");

    // gallery: buttons move it, and a photo opens zoomed
    await expect(page.getByTestId("gallery-position")).toHaveText("1 of 3");
    await page.getByRole("button", { name: "Next photo" }).click();
    await expect(page.getByTestId("gallery-position")).toHaveText("2 of 3");
    await page.getByRole("button", { name: "Zoom photo 2" }).click();
    const dialog = page.getByRole("dialog");
    await expect.poll(() => dialog.locator("img").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1200);
    await dialog.getByRole("button", { name: "Zoom in" }).click();
    expect(await page.getByTestId("zoom-area").evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    await expect(page.getByTestId("sticky-bar")).toBeInViewport();
    await page.getByTestId("add-sticky").click();
    await expect(page.getByTestId("sticky-bar").getByRole("button", { name: "Get my price (1 added)" })).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  test("a GSTIN product tells a guest it needs an active GSTIN, and links to the rule @smoke @prod", async ({ page }) => {
    await page.goto("/products/P03");
    const verdict = page.getByTestId("verdict");
    await expect(verdict).toHaveAttribute("data-status", "blocked");
    await expect(verdict).toContainText("Needs an active GSTIN (R_GSTIN)");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await verdict.getByRole("link", { name: "R_GSTIN" }).click();
    await expect(page).toHaveURL(/\/trust#rule-R_GSTIN$/);
    await expect(page.locator("#rule-R_GSTIN")).toBeVisible();
  });

  test("a card on the list opens its page, and the swipe gallery responds to a drag", async ({ page }) => {
    await page.goto("/products");
    const card = page.getByTestId("product-card").first();
    const name = (await card.getByRole("heading").innerText()).trim();
    await card.getByRole("heading").getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await photoLoaded(page);
    const box = (await page.getByTestId("gallery").locator("img").first().boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.85, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.15, box.y + box.height / 2, { steps: 12 });
    await page.mouse.up();
    await expect(page.getByTestId("gallery-position")).toHaveText("2 of 3");
  });

  test("every kind of unknown ID is the same 404, in the same time class @prod", async ({ request }) => {
    const misses = ["P99", "P00", "p04", "P4", "P004", "abc", "P04x", "x".repeat(200)];
    const seen: { id: string; status: number; text: string; ms: number }[] = [];
    for (const id of misses) {
      const times: number[] = [];
      let status = 0;
      let text = "";
      for (let i = 0; i < 5; i++) {
        const started = Date.now();
        const res = await request.get(`/products/${id}`);
        times.push(Date.now() - started);
        status = res.status();
        // what a visitor sees: the markup without scripts (they carry the requested path and a nonce)
        text = (await res.text()).replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      }
      seen.push({ id, status, text, ms: times.sort((a, b) => a - b)[2] });
    }
    console.log("[404] median ms", Object.fromEntries(seen.map((s) => [s.id.slice(0, 8), s.ms])));
    expect(seen.map((s) => s.status)).toEqual(misses.map(() => 404));
    expect(new Set(seen.map((s) => s.text)).size).toBe(1);
    expect(seen[0].text).toContain("Page Not Found");
    const ms = seen.map((s) => s.ms);
    expect(Math.max(...ms) - Math.min(...ms)).toBeLessThan(150);
  });

  test("per-language metadata and structured data @prod", async ({ page }) => {
    await page.goto("/products/P23?lang=hi");
    await expect(page).toHaveTitle(/Cloud CCTV: .*[ऀ-ॿ]/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /[ऀ-ॿ]/);
    await expect(page.locator('link[rel="alternate"][hreflang="pa"]')).toHaveAttribute("href", /\/products\/P23\?lang=pa$/);
    await expect(page.getByTestId("reviews")).toContainText("नमूना रिव्यू (डेमो)");

    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
    expect(ld["@type"]).toBe("Product");
    expect(ld.offers).toMatchObject({ lowPrice: 199, highPrice: 299, priceCurrency: "INR" });
    expect(ld.aggregateRating).toBeUndefined();
    expect(ld.review).toBeUndefined();
  });

  test("360 px in all 3 languages: no horizontal scroll, 44 px controls", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/products/P03");
    for (const language of [null, "हिन्दी", "ਪੰਜਾਬੀ"]) {
      if (language) {
        await page.getByRole("button", { name: /menu/i }).click();
        await page.getByRole("button", { name: language }).first().click();
        await page.getByRole("button", { name: /menu/i }).click();
      }
      expect(await overflow(page), language ?? "en").toBeLessThanOrEqual(0);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll("main button, main a")]
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(({ el, r }) => r.width > 0 && !el.closest('[aria-hidden="true"]') && (r.height < 43.5 || r.width < 43.5))
          .map(({ el, r }) => `${el.tagName} ${el.textContent?.trim().slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)}`)
      );
      expect(small, language ?? "en").toEqual([]);
    }
  });

  test("axe: no serious or critical violations", async ({ page }) => {
    const { default: AxeBuilder } = await import("@axe-core/playwright");
    for (const id of ["P04", "P03"]) {
      await page.goto(`/products/${id}`);
      await photoLoaded(page);
      const result = await new AxeBuilder({ page }).analyze();
      const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`), id).toEqual([]);
    }
  });
});
