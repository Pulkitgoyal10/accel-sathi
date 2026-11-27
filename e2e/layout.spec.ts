import { test, expect, type Page } from "@playwright/test";

const WIDTHS = [360, 390, 768, 1024, 1280, 1550, 1920];
const PAGES = ["/", "/products", "/products/P04", "/journey"];

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/**
 * Nothing in the header may be cut off: every visible link and button is fully inside the window
 * and inside the header, no two of them overlap, and no label is clipped by its own box.
 */
const headerProblems = (page: Page) =>
  page.evaluate(() => {
    const header = document.querySelector('[data-testid="site-header"]')!;
    const bounds = header.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const items = [...header.querySelectorAll("a, button")]
      .map((el) => ({ el: el as HTMLElement, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && r.height > 0);
    const problems: string[] = [];
    const name = (el: HTMLElement) => el.getAttribute("aria-label") || el.textContent?.trim() || el.tagName;
    for (const { el, r } of items) {
      if (r.left < -0.5 || r.right > width + 0.5) problems.push(`outside window: ${name(el)} ${Math.round(r.left)}-${Math.round(r.right)}/${width}`);
      if (r.top < bounds.top - 0.5 || r.bottom > bounds.bottom + 0.5) problems.push(`outside header: ${name(el)}`);
      if (el.scrollWidth > el.clientWidth + 1) problems.push(`label clipped: ${name(el)}`);
      // anything that hides its overflow around the item would cut it off
      for (let p = el.parentElement; p && p !== header; p = p.parentElement) {
        if (getComputedStyle(p).overflowX === "visible") continue;
        const box = p.getBoundingClientRect();
        if (r.left < box.left - 0.5 || r.right > box.right + 0.5) problems.push(`cut by container: ${name(el)}`);
      }
    }
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i].r;
        const b = items[j].r;
        if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) {
          problems.push(`overlap: ${name(items[i].el)} / ${name(items[j].el)}`);
        }
      }
    }
    return problems;
  });

async function setLanguage(page: Page, label: string, width: number) {
  if (width < 768) {
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.locator("#site-menu").getByRole("button", { name: label }).click();
    await page.getByRole("button", { name: "Close menu" }).click();
  } else {
    await page.getByTestId("site-header").getByRole("button", { name: label }).click();
  }
}

test.describe("V2d: header at every width", () => {
  for (const width of WIDTHS) {
    test(`${width}px: no horizontal overflow and nothing clipped on every page, in 3 languages @prod`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const path of PAGES) {
        await page.goto(path);
        await expect(page.getByTestId("site-header")).toBeVisible();
        if (path === "/journey") await expect(page.locator("[data-step]")).toBeVisible();
        for (const language of ["EN", "हिन्दी", "ਪੰਜਾਬੀ"]) {
          if (language !== "EN") await setLanguage(page, language, width);
          const where = `${path} ${language}`;
          expect(await overflow(page), where).toBeLessThanOrEqual(0);
          expect(await headerProblems(page), where).toEqual([]);
        }
        // from 1280 the links are in the bar; below it they are in the menu
        const inline = page.getByRole("navigation", { name: "Main navigation" });
        if (width >= 1280) {
          await expect(inline.getByRole("link")).toHaveCount(6);
          await expect(page.getByRole("button", { name: "Open menu" })).toBeHidden();
        } else {
          await expect(inline).toBeHidden();
          await page.getByRole("button", { name: "Open menu" }).click();
          await expect(page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link")).toHaveCount(6);
          await page.keyboard.press("Escape");
        }
        // the language switch is in the bar from 768
        const languageGroup = page.getByTestId("site-header").getByRole("group", { name: "Language selection" });
        if (width >= 768) await expect(languageGroup.getByRole("button")).toHaveCount(3);
        else await expect(languageGroup).toBeHidden();
        await expect(page.getByTestId("tabbar")).toBeVisible({ visible: width < 768 });
      }
    });
  }
});

test.describe("V2d: phone tab bar, compare and search", () => {
  test("the tab bar has 44px targets, sits under other bottom bars and hides for the keyboard @smoke", async ({ page }) => {
    await page.goto("/products");
    const bar = page.getByTestId("tabbar");
    await expect(bar).toBeInViewport();
    for (const el of await bar.locator("a, button").all()) {
      const box = (await el.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }
    await page.getByRole("button", { name: "Add to bundle" }).first().click();
    await expect(page.getByTestId("cart-count")).toHaveText("1");
    const tray = (await page.getByTestId("bundle-bar").boundingBox())!;
    expect(tray.y + tray.height).toBeLessThanOrEqual((await bar.boundingBox())!.y + 0.5);

    await page.goto("/products/P04");
    const sticky = (await page.getByTestId("sticky-bar").boundingBox())!;
    expect(sticky.y + sticky.height).toBeLessThanOrEqual((await bar.boundingBox())!.y + 0.5);

    await page.goto("/products");
    await page.waitForLoadState("networkidle");
    await page.getByRole("searchbox").focus();
    await expect(bar).toBeHidden();
    await page.getByRole("searchbox").blur();
    await expect(bar).toBeVisible();
  });

  test("the end of the page is not hidden behind the tab bar", async ({ page }) => {
    await page.goto("/trust");
    // The audit card fills in after load and makes the page taller: wait for it before scrolling.
    await expect(page.getByTestId("audit-chain")).not.toContainText("Checking", { timeout: 20000 });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const footer = (await page.locator("footer").boundingBox())!;
    const bar = (await page.getByTestId("tabbar").boundingBox())!;
    expect(footer.y + footer.height).toBeLessThanOrEqual(bar.y + 0.5);
  });

  test("compare three products side by side; a fourth cannot be ticked @smoke @prod", async ({ page }) => {
    await page.goto("/products?nogstin=0");
    const boxes = page.getByRole("checkbox");
    for (let i = 0; i < 3; i++) await boxes.nth(i).check();
    await expect(boxes.nth(3)).toBeDisabled();
    await page.getByTestId("compare-go").click();
    await expect(page).toHaveURL(/\/compare\?ids=P\d\d,P\d\d,P\d\d$/);
    const table = page.getByTestId("compare-table");
    await expect(table.locator("thead th")).toHaveCount(3);
    await expect(table.locator('td[data-attr="price"]')).toHaveCount(3);
    await expect(table.getByTestId("compare-verdict")).toHaveCount(3);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test("/compare at 360px: three columns fit, extra and unknown IDs are explained", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/compare?ids=P04,P03,P23,P01,nope");
    await expect(page.getByTestId("compare-table").locator("thead th")).toHaveCount(3);
    await expect(page.getByText("Only the first 3 products are shown.")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.goto("/compare");
    await expect(page.getByTestId("compare-empty")).toBeVisible();
  });

  test("search opens with Ctrl+K and the icon; finds products, pages and questions @smoke @prod", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Control+k");
    const palette = page.getByTestId("command-palette");
    await expect(palette).toBeVisible();
    const input = palette.getByRole("combobox");
    await input.fill("camera");
    await expect(palette.getByRole("option").first()).toContainText("Cloud CCTV");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/products\/P23$/);

    await page.getByTestId("open-search").click();
    await input.fill("GSTIN");
    await expect(palette.getByRole("group", { name: "Questions" }).or(palette.getByText("Questions", { exact: true })).first()).toBeVisible();
    await input.fill("trust");
    await palette.getByRole("option", { name: "Trust", exact: true }).click();
    await expect(page).toHaveURL(/\/trust$/);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test("axe: header, tab bar, compare and search have no serious or critical violations", async ({ page }) => {
    const { default: AxeBuilder } = await import("@axe-core/playwright");
    const check = async (label: string) => {
      const result = await new AxeBuilder({ page }).analyze();
      const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`), label).toEqual([]);
    };
    await page.goto("/compare?ids=P04,P03,P23");
    await check("compare");
    await page.goto("/products");
    await check("products with category tabs");
    await page.getByTestId("open-search").click();
    await page.getByTestId("command-palette").getByRole("combobox").fill("wifi");
    await expect(page.getByTestId("command-palette").getByRole("option").first()).toBeVisible();
    await check("search palette");
  });
});
