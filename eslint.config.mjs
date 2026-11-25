import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  {
    ignores: [
      ".next/**",
      ".claude/**",
      "coverage/**",
      "next-env.d.ts",
      "scripts/**",
      "data/**",
      "docs/**",
      "node_modules/**",
      "postcss.config.mjs",
    ],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  // Decision-layer boundary: src/domain is pure TypeScript. No I/O, no AI, no framework,
  // no server modules, no process.env. Enforced here and in tests/security/boundary.test.ts.
  {
    files: ["src/domain/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "@google/genai", message: "The domain layer has no AI. EXPLAIN, DECIDE, FORGET." },
            { name: "stripe", message: "The domain layer does no payments I/O." },
            { name: "next", message: "The domain layer must not import a framework." },
            { name: "react", message: "The domain layer must not import a framework." },
            { name: "react-dom", message: "The domain layer must not import a framework." },
            { name: "server-only", message: "The domain layer is not a server module." },
            { name: "fs", message: "The domain layer does no I/O." },
            { name: "drizzle-orm", message: "The domain layer has no database access." },
            { name: "mongodb", message: "The domain layer has no database access." },
            { name: "better-auth", message: "The domain layer has no auth clients." },
          ],
          patterns: [
            { group: ["drizzle-orm/*", "drizzle-kit", "drizzle-kit/*"], message: "The domain layer has no database access." },
            { group: ["@neondatabase/*"], message: "The domain layer has no database access." },
            { group: ["@electric-sql/*"], message: "The domain layer has no database access." },
            { group: ["mongodb/*", "better-auth/*"], message: "The domain layer has no database or auth clients." },
            { group: ["**/server/db", "**/server/db/*", "@/server/db", "@/server/db/*"], message: "The domain layer must not import src/server/db." },
            { group: ["@upstash/*"], message: "The domain layer has no network or Redis I/O." },
            { group: ["@modelcontextprotocol/*"], message: "The domain layer must not depend on MCP." },
            { group: ["next/*"], message: "The domain layer must not import a framework." },
            { group: ["@/server", "@/server/*"], message: "The domain layer must not import server modules." },
            { group: ["**/server", "**/server/*"], message: "The domain layer must not import server modules." },
            { group: ["**/mcp", "**/mcp/*"], message: "The domain layer must not import the judge MCP server." },
            { group: ["node:*"], message: "The domain layer does no I/O." },
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[object.name='process']",
          message: "The domain layer must not read process (including process.env).",
        },
      ],
    },
  },
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
        },
      ],
    },
  },
];

export default eslintConfig;
