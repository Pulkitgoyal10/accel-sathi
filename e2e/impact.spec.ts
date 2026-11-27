import { test, expect } from "@playwright/test";

// V8a + V8b on the seeded dev data.

test.describe("V8: events and the impact page", () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${Math.floor(10 + Math.random() * 200)}` });
  });

  test("nothing is sent until analytics is allowed; after it, funnel steps are stored @smoke", async ({ page }) => {
    const sent: string[] = [];
    page.on("request", (r) => {
      if (r.url().endsWith("/api/events")) sent.push(r.postData() ?? "");
    });
    await page.goto("/journey");
    const banner = page.getByTestId("analytics-banner");
    await expect(banner).toBeVisible();
    await page.waitForTimeout(2500);
    expect(sent).toEqual([]);

    const first = page.waitForRequest((r) => r.url().endsWith("/api/events"), { timeout: 20000 });
    await banner.getByRole("button", { name: "Allow" }).click();
    await expect(banner).toBeHidden();
    expect((await first).postData()).toContain("landing");

    const next = page.waitForRequest((r) => r.url().endsWith("/api/events"), { timeout: 20000 });
    await page.locator("button", { hasText: "I don't have a GSTIN" }).click();
    await page.locator("button", { hasText: "Continue to Advisor" }).click();
    expect((await next).postData()).toContain("advisor");

    // The tracker sends with keepalive, whose reply a browser does not expose, so the count is read from a direct call.
    const reply = await page.evaluate(async () =>
      (await fetch("/api/events", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ events: [{ name: "quote", props: { step: 3 } }] }) })).json()
    );
    expect(reply).toEqual({ ok: true, stored: 1 });

    const jobs = await page.request.post("/api/jobs/run", { data: {}, headers: { origin: "http://localhost:3000" } });
    expect(jobs.ok()).toBe(true);
  });

  test("/impact: the stream ticks, the sections are labelled and the presets give 436, 473 and 580 @smoke", async ({ page }) => {
    await page.goto("/impact");
    const leads = page.getByTestId("sim-leads");
    const first = Number(await leads.getAttribute("data-value"));
    await expect.poll(async () => Number(await leads.getAttribute("data-value")), { timeout: 8000 }).toBeGreaterThan(first);
    await page.getByTestId("sim-toggle").click();

    await expect(page.getByTestId("impact-deployment")).toContainText("Demo data + live");
    await expect(page.getByTestId("chart-conversion").locator("path.recharts-curve").first()).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId("chart-conversion")).toContainText("with Sathi (simulated)");

    for (const [preset, customers] of [["Conservative", "436"], ["Base", "473"], ["Stretch", "580"]]) {
      await page.getByTestId(`preset-${preset}`).click();
      await expect(page.getByTestId("lab-customers")).toHaveText(customers);
    }
    await page.getByTestId("slider-kycFailurePct").fill("10");
    await expect(page.getByTestId("lab-customers")).not.toHaveText("580");

    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const shot = (locator: string, file: string) => page.getByTestId(locator).screenshot({ path: `docs/v2/screens/V8b/${file}.png` });
    await shot("impact-simulated", "01-simulated");
    await shot("impact-deployment", "02-deployment");
    await shot("impact-lab", "03-lab");
  });
});
