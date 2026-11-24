# Judge MCP server (local, read-only)

A stdio MCP server that lets a judge ask Claude Desktop about the decision layer. It reads the rule registry, the catalogue file and `src/data/aggregates.json`. It writes nothing, calls no network, runs no AI, and rejects anything that looks like a GSTIN, phone number or PAN.

## Tools

| Tool | Returns |
|---|---|
| `list_rules` | Every entry in `RULE_REGISTRY` (id, version, title, checks, illustrative basis) |
| `explain_rule` | One registry entry, by id (for example `R_GSTIN`) |
| `build_quote` | A bundle for a **synthetic** profile and categories, with the TOPSIS ranking breakdown, held products and `notSelected` |
| `leak_data` | Funnel and avoidable-leak figures from `aggregates.json` |
| `project_status` | Section 1 of `plan/2_SOLUTION_BUILT_AND_VALIDATED.md` |

`build_quote` profile fields (all required, no others allowed): `cityTier` (1 or 2), `employeeCount`, `numSites`, `hasGstin`, `gstinStatus` (`Active`, `Cancelled`, `Suspended`, `NotFound` or `null`), `segment` (`micro`, `prof`, `multi`, `mfg`). `categories` must be catalogue categories, for example `["Connectivity"]`. Popularity is not used, so results are the same every time.

## Claude Desktop config (Windows)

Add this to `claude_desktop_config.json` (Settings, Developer, Edit Config), then restart Claude Desktop:

```json
{
  "mcpServers": {
    "accel-sathi-judge": {
      "command": "cmd",
      "args": ["/c", "npx", "tsx", "C:\\dev\\accel-sathi\\mcp\\judge-server.ts"]
    }
  }
}
```

The path assumes the repo is at `C:\dev\accel-sathi`. Change it if yours is elsewhere. `tsx` is already a dev dependency of this repo, and the server needs `npm.cmd install` to have been run once.

## Try it by hand

```powershell
npx.cmd tsx mcp/judge-server.ts
```

It waits silently on stdin (the protocol runs over stdout, so its only message goes to stderr). Press Ctrl+C to stop.

## Boundaries

- `src/domain` may not import `mcp/` or `@modelcontextprotocol/*` (ESLint rule, tested in `tests/mcp/judge.test.ts`).
- The SDK is a dev dependency and `mcp/` is never imported from `src/`, so it is not in the Next.js bundle.
- Tool logic lives in `mcp/judge-tools.ts` as plain functions, unit-tested without the protocol.
