import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  use: {
    baseURL: "http://localhost:3000",
    viewport: { width: 390, height: 844 }, // iPhone 14 default
  },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
  ],
});
