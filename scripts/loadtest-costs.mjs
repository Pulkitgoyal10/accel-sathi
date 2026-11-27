// V11: store operations per request, one request at a time, against a server started with LOADTEST=1.
// npm run loadtest:costs. Uses the account loadtest-200@load.test (removed by loadtest:clean).
import { createHash, createHmac, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";

process.loadEnvFile(".env.local");
const base = process.env.BASE_URL || "http://localhost:3000";
const secret = process.env.TOKEN_SECRET;
const token = createHmac("sha256", secret).update("accel-sathi-loadtest-v1").digest("hex");
const jar = new Map();

async function call(path, body, extra = {}) {
  const res = await fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      "x-loadtest-token": token,
      origin: base,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(jar.size ? { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
      ...extra,
    },
  });
  for (const c of res.headers.getSetCookie()) {
    const [pair] = c.split(";");
    const i = pair.indexOf("=");
    jar.set(pair.slice(0, i), pair.slice(i + 1));
  }
  const text = await res.text();
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  return res.headers.get("content-type")?.includes("json") ? JSON.parse(text) : null;
}

const health = async () => {
  const res = await fetch(`${base}/api/health?deep=1`, {
    headers: { "x-health-token": createHash("sha256").update(secret).digest("hex"), "x-loadtest-token": token },
  });
  return (await res.json()).storeOps;
};

const rows = [];
async function measure(name, run) {
  const before = await health();
  const t0 = performance.now();
  const result = await run();
  const ms = Math.round(performance.now() - t0);
  await new Promise((r) => setTimeout(r, 300));
  const after = await health();
  rows.push({
    name,
    ms,
    postgres: after.postgresRequests - before.postgresRequests,
    mongo: after.mongoCommands - before.mongoCommands,
  });
  return result;
}

const profile = { cityTier: 2, employeeCount: 12, numSites: 1, hasGstin: true, gstinStatus: "Active", segment: "prof" };
const contact = "loadtest-200@load.test";

await measure("GET /", () => call("/"));
await measure("GET /products", () => call("/products"));
await measure("GET /products/[id]", () => call("/products/P04"));
await measure("POST /api/quote", () => call("/api/quote", { profile, needs: { productIds: ["P01"] } }));
await measure("POST /api/agent (mocked model)", () => call("/api/agent", { messages: [{ role: "user", content: "What does product P01 cost?" }], lang: "en" }));
const sent = await measure("POST /api/account/otp/send", () => call("/api/account/otp/send", { channel: "email", contact, consent: true }));
await measure("POST /api/account/otp/verify", () =>
  call("/api/account/otp/verify", { channel: "email", contact, code: sent.demoCode, consent: true, language: "en" })
);
await measure("POST /api/cart (add)", () => call("/api/cart", { op: "add", productId: "P01", profile }));
const review = await measure("POST /api/checkout/review", () => call("/api/checkout/review", { profile }));
const consent = await measure("POST /api/consent", () =>
  call("/api/consent", { purposes: ["advisor", "kyc", "order_tracking"], checkboxes: { advisor: true, kyc: true, order_tracking: true }, language: "en" })
);
const order = await measure("POST /api/order", () =>
  call(
    "/api/order",
    { consentToken: consent.consentToken, quoteToken: review.quoteToken, paymentMethod: "upi_qr", install: { city: "Ludhiana", area: "Main Market" } },
    { "idempotency-key": randomUUID() }
  )
);
const intent = order.payUrl.split("/").pop().split("?")[0];
await measure("POST /api/payments/intent/[id]", () => call(`/api/payments/intent/${intent}`, { outcome: "success", method: "upi_qr", billing: "monthly" }));

console.table(rows);
mkdirSync("docs/scale/raw", { recursive: true });
writeFileSync("docs/scale/raw/per-request-costs.json", JSON.stringify(rows, null, 2) + "\n");
