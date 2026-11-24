/**
 * mcp/judge-server.ts
 * Local, read-only MCP server (stdio) so a judge can interrogate the decision layer
 * from Claude Desktop. Run: npx.cmd tsx mcp/judge-server.ts
 * Nothing here writes, calls the network, or accepts real identifiers.
 * stdout is the protocol channel: never console.log here (use stderr).
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { JudgeToolError, SyntheticProfileSchema, buildQuote, explainRule, leakData, listRules, projectStatus } from "./judge-tools";

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

function run(fn: () => unknown): ToolResult {
  try {
    const out = fn();
    return { content: [{ type: "text", text: typeof out === "string" ? out : JSON.stringify(out, null, 2) }] };
  } catch (e) {
    const msg = e instanceof JudgeToolError ? e.message : "Tool failed.";
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;

const server = new McpServer({ name: "accel-sathi-judge", version: "1.0.0" });

server.registerTool(
  "list_rules",
  {
    description: "List every rule in the Accel Sathi rule registry (id, version, title, what it checks, illustrative basis).",
    annotations: READ_ONLY,
  },
  async () => run(() => listRules())
);

server.registerTool(
  "explain_rule",
  {
    description: "Explain one rule from the registry by id, for example R_GSTIN.",
    inputSchema: { id: z.string().max(40) },
    annotations: READ_ONLY,
  },
  async ({ id }) => run(() => explainRule(id))
);

server.registerTool(
  "build_quote",
  {
    description:
      "Build a bundle for a SYNTHETIC business profile and categories. Returns items, held products, notSelected and the TOPSIS ranking breakdown. Rejects anything that looks like a GSTIN, phone or PAN.",
    inputSchema: { profile: SyntheticProfileSchema, categories: z.array(z.string().max(40)).max(10) },
    annotations: READ_ONLY,
  },
  async ({ profile, categories }) => run(() => buildQuote(profile, categories))
);

server.registerTool(
  "leak_data",
  {
    description: "Funnel and avoidable-leak figures from the 5,000-lead audit (aggregates.json).",
    annotations: READ_ONLY,
  },
  async () => run(() => leakData())
);

server.registerTool(
  "project_status",
  {
    description: "Section 1 of plan/2_SOLUTION_BUILT_AND_VALIDATED.md: what is validated, built or simulated.",
    annotations: READ_ONLY,
  },
  async () => run(() => projectStatus())
);

async function main() {
  await server.connect(new StdioServerTransport());
  console.error("accel-sathi-judge MCP server running on stdio (read-only)");
}

main().catch((e) => {
  console.error("Judge MCP server failed to start:", e instanceof Error ? e.message : "unknown error");
  process.exit(1);
});
