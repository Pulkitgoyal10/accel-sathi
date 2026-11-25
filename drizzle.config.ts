import { defineConfig } from "drizzle-kit";

// Migrations use the UNPOOLED connection. The app uses the pooled DATABASE_URL.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED ?? "" },
});
