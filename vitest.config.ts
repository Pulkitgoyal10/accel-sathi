import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    exclude: ["node_modules/**", "e2e/**", "dist/**", ".claude/**"],
    coverage: {
      provider: "v8",
      include: ["src/domain/**"],
      reporter: ["text", "lcov"],
    },
  },
  resolve: {
    alias: {
      "server-only": path.resolve(__dirname, "./node_modules/server-only/empty.js"),
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
