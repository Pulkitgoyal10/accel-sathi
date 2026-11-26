import { test, expect } from "@playwright/test";

/** V5b. The default headless shell refuses notifications, so this runs in full Chromium's headless mode. */
test.use({ channel: "chromium" });

test("the service worker shows a pushed message as a notification", async ({ page, context }) => {
  await context.grantPermissions(["notifications"]);
  await page.goto("/");
  const cdp = await context.newCDPSession(page);
  let registrationId = "";
  cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => {
    registrationId = e.registrations.find((r) => !r.isDeleted)?.registrationId ?? registrationId;
  });
  await cdp.send("ServiceWorker.enable");
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => registrationId).not.toBe("");
  await cdp.send("ServiceWorker.deliverPushMessage", {
    origin: new URL(page.url()).origin,
    registrationId,
    data: JSON.stringify({ title: "Installation booked", body: "Simulated", url: "/account/notifications", tag: "t1" }),
  });
  await expect
    .poll(() => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.title)))
    .toEqual(["Installation booked"]);
});
