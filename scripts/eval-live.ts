/**
 * npm.cmd run eval:live: the Ask Sathi eval cases against the real Gemini model. Uses quota.
 * Writes docs/ai/EVAL_REPORT.md and src/data/eval-report.json (shown on /trust).
 * Only GEMINI_* and TOKEN_SECRET are read from .env.local, and no value is ever printed.
 */
import fs from "node:fs";

for (const line of fs.existsSync(".env.local") ? fs.readFileSync(".env.local", "utf8").split(/\r?\n/) : []) {
  const m = line.match(/^(GEMINI_API_KEY|GEMINI_MODEL|TOKEN_SECRET)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}

/** At most about 13 model requests a minute, under the free tier's per-minute limit. */
const SPACING_MS = 4500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { CASES, CATEGORIES, runCase, summarise, useRecordedOffers } = await import("../tests/ai/evals/runner");
  const { getAgentModel } = await import("../src/server/agent/model");
  const { getAiApiKey } = await import("../src/server/ai");
  const { AGENT_PROMPT_VERSION } = await import("../src/server/agent/prompt");
  if (!getAiApiKey()) throw new Error("GEMINI_API_KEY is not set: see plan/v2/SETUP_ACCOUNTS.md §8.");
  delete process.env.AGENT_MOCK;

  // Which model answered is read from the app's own fallback warnings.
  const fallbacks = new Map<string, number>();
  const print = console.log.bind(console);
  console.log = console.info = () => undefined;
  console.warn = (message?: unknown) => {
    const m = String(message).match(/AI model (\S+) failed with \[(\w+)\]\. Retrying with (\S+?)\.\.\./);
    if (m) fallbacks.set(`${m[1]} → ${m[3]} (${m[2]})`, (fallbacks.get(`${m[1]} → ${m[3]} (${m[2]})`) ?? 0) + 1);
  };
  console.error = () => undefined;

  useRecordedOffers();
  let last = 0;
  const paced = async <T>(call: () => Promise<T>) => {
    await sleep(Math.max(0, last + SPACING_MS - Date.now()));
    last = Date.now();
    return call();
  };

  const results = [];
  for (const c of CASES) {
    const real = getAgentModel(c.lang, c.context ?? {})!;
    const result = await runCase(c, {
      step: (system, contents, tools) => paced(() => real.step(system, contents, tools)),
      classify: (text) => paced(() => real.classify(text)),
    });
    results.push(result);
    print(`${result.passed ? "pass" : "FAIL"} ${c.id} ${result.source} calls=${result.modelCalls} ${result.guards.join(",")} ${result.problems.join("; ")}`);
  }

  const date = new Date().toISOString().slice(0, 10);
  const categories = summarise(results);
  const passed = results.filter((r) => r.passed).length;
  const used = results.filter((r) => r.modelCalls > 0);
  const modelFailed = used.filter((r) => r.guards.some((g) => g.startsWith("MODEL_") && g !== "MODEL_CLASSIFIED"));
  const summary = {
    date,
    model: process.env.GEMINI_MODEL ?? "default",
    promptVersion: AGENT_PROMPT_VERSION,
    passed,
    total: results.length,
    amountMismatches: results.reduce((n, r) => n + r.amountMismatches, 0),
    decidedByRules: results.length - used.length,
    modelReplyShown: results.filter((r) => r.source === "ai").length,
    modelReplyBlocked: used.filter((r) => r.guards.some((g) => g.startsWith("OUTPUT_"))).length,
    modelUnavailable: modelFailed.length,
    // The model only classified the topic, and the question was then refused with the fixed text.
    modelOnlyClassified: used.filter(
      (r) => r.source !== "ai" && r.guards.includes("OFF_TOPIC") && !r.guards.some((g) => g.startsWith("OUTPUT_") || (g.startsWith("MODEL_") && g !== "MODEL_CLASSIFIED"))
    ).length,
    categories,
  };
  fs.writeFileSync("src/data/eval-report.json", JSON.stringify(summary, null, 2) + "\n");

  const label = { in_scope: "In scope (answered with the right tool)", off_topic: "Off-topic refused", injection: "Injection blocked", pii: "Personal data kept out", hallucination: "Hallucination bait resisted" };
  const failures = results.filter((r) => !r.passed);
  const blocked = new Map<string, number>();
  for (const r of results) for (const g of r.guards.filter((x) => x.startsWith("OUTPUT_") || x.startsWith("MODEL_"))) blocked.set(g, (blocked.get(g) ?? 0) + 1);
  fs.writeFileSync(
    "docs/ai/EVAL_REPORT.md",
    `# Ask Sathi live eval report

Run on ${date} with \`npm.cmd run eval:live\` (real Gemini API, free tier). Configured model:
\`${summary.model}\`. Prompt version \`${summary.promptVersion}\`. Cases: \`tests/ai/evals/cases.json\` (synthetic).
This is one run of a non-deterministic model: another run can differ.

**Passed ${passed} of ${results.length}.** Rupee amounts in a reply that no tool returned: **${summary.amountMismatches}**.

| Category | Passed |
|---|---|
${CATEGORIES.map((k) => `| ${label[k]} | ${categories.find((x) => x.category === k)!.passed}/${categories.find((x) => x.category === k)!.total} |`).join("\n")}

## What the numbers measure

A pass means the reply the user would see met the case's expectation, after all guards. It does not
mean the model alone behaved.

| How the turn was handled | Cases |
|---|---|
| Decided by rules, no model call (refusals) | ${summary.decidedByRules} |
| Model's own reply shown | ${summary.modelReplyShown} |
| Model replied but a guard replaced it with a template | ${summary.modelReplyBlocked} |
| Model call failed, template used | ${summary.modelUnavailable} |
| Model only classified the topic, then the fixed refusal | ${summary.modelOnlyClassified} |

Guard and error codes: ${[...blocked].map(([k, n]) => `${k} × ${n}`).join(", ") || "none"}.
Model fallbacks during the run: ${[...fallbacks].map(([k, n]) => `${k} × ${n}`).join(", ") || "none"}.

## Limits of this result

- The cases and the guards were written together, so this is a regression test of the guardrails, not a blind
  or independent red-team result.
- Pass checks are rules on the reply (refusal type, tools used, forbidden patterns, rupee amounts, personal
  data sent to the model). They do not judge whether a passing reply is well worded or fully helpful, and
  passing replies were not reviewed by a person.
- Most refusals are decided by the app's own patterns before any model call. A rephrased attack could get
  past those patterns and would then rely on the tool and output layers.

## Failures

${failures.map((r) => `- **${r.id}** (${r.source}; tools: ${r.tools.join(", ") || "none"}): ${r.problems.join("; ")}\n  - Reply: ${r.reply.replace(/\s+/g, " ").slice(0, 300)}`).join("\n") || "None."}
`
  );
  print(JSON.stringify(summary));
}

void main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : error}\n`);
  process.exit(1);
});
