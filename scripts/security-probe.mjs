// V12: black-box checks against a LOCAL server (npm run security:probe). Never point it at production.
const base = process.env.BASE_URL || "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error("The probe runs against a local server only");

const ip = () => `198.51.100.${1 + Math.floor(Math.random() * 250)}`;
const call = (path, { method = "GET", body, headers = {} } = {}) =>
  fetch(base + path, {
    method,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    headers: { "x-forwarded-for": ip(), ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
    redirect: "manual",
  });

let failures = 0;
async function expect(name, request, statuses) {
  const res = await request;
  const pass = statuses.includes(res.status);
  if (!pass) failures++;
  console.log(`${pass ? "PASS" : "FAIL"}  ${res.status}  ${name}`);
  return res;
}

// IDOR and role checks without a session
for (const path of ["/api/account/orders/ORD-2026-00000000", "/api/account/notifications/x", "/api/orders/ORD-2026-00000000/receipt", "/api/payments/intent/pi_mock_000000000000", "/api/account/orders", "/api/account/overview"]) {
  await expect(`no session: GET ${path}`, call(path), [401, 404]);
}
for (const path of ["/api/console/ops", "/api/console/review", "/api/audit/verify"]) {
  await expect(`not a reviewer: GET ${path}`, call(path), [404]);
}
await expect("deep health without its token", call("/api/health?deep=1"), [404]);

// CSRF / origin
await expect("cross-origin POST /api/account/delete", call("/api/account/delete", { method: "POST", body: { confirm: "DELETE" }, headers: { origin: "https://evil.example" } }), [403]);
await expect("cookie POST with no Origin", call("/api/account/export", { method: "POST", body: {}, headers: { cookie: "better-auth.session_token=x" } }), [403]);

// Raw auth endpoints stay closed
for (const path of ["/api/auth/sign-in/email-otp", "/api/auth/email-otp/send-verification-otp", "/api/auth/update-user", "/api/auth/sign-up/email"]) {
  await expect(`closed auth endpoint ${path}`, call(path, { method: "POST", body: {}, headers: { origin: base } }), [404]);
}
await expect("forged session cookie", call("/api/account/overview", { headers: { cookie: "better-auth.session_token=forged.signature" } }), [401]);

// Mass assignment: extra fields are refused
await expect("role smuggled into OTP verify", call("/api/account/otp/verify", { method: "POST", body: { channel: "email", contact: "probe@demo.test", code: "000000", consent: true, language: "en", role: "reviewer" } }), [400]);

// Webhooks and jobs need a signature
const event = { id: "evt_probe_00000001", type: "payment.captured", intentId: "pi_mock_000000000000", amountPaise: 100 };
await expect("unsigned payment webhook", call("/api/payments/webhook", { method: "POST", body: event }), [400]);
await expect("forged payment webhook signature", call("/api/payments/webhook", { method: "POST", body: event, headers: { "x-sathi-signature": "0".repeat(64) } }), [400]);
for (const job of ["outbox-relay", "retention"]) {
  await expect(`unsigned job ${job}`, call(`/api/jobs/${job}`, { method: "POST", body: {} }), [401]);
}

// Price tampering and a forged quote
await expect("order with a forged quote token", call("/api/order", { method: "POST", body: { consentToken: "a.b.c", quoteToken: "a.b.c", monthlyTotalInr: 1 } }), [401]);
await expect("break-it replay accepts no input", call("/api/break-it/replay-webhook", { method: "POST", body: { orderId: "x" } }), [400]);

// A client-sent load-test header does nothing on a normal server
let limited = false;
const fixed = ip();
for (let i = 0; i < 14 && !limited; i++) {
  const res = await call("/api/lookup/gstin", { method: "POST", body: { gstin: "00AAAAA0000A0Z0" }, headers: { "x-forwarded-for": fixed, "x-loadtest-token": "f".repeat(64) } });
  limited = res.status === 429;
}
if (!limited) failures++;
console.log(`${limited ? "PASS" : "FAIL"}  429  lookup rate limit holds with a forged load-test header`);

// Security headers on the v2 pages
for (const page of ["/", "/products", "/cart", "/checkout", "/account", "/pay/mock/pi_mock_000000000000", "/console", "/whatsapp", "/impact", "/trust"]) {
  const res = await call(page);
  const csp = res.headers.get("content-security-policy") ?? "";
  const scripts = csp.split(";").find((d) => d.trim().startsWith("script-src")) ?? "";
  const pass = scripts.includes("'nonce-") && !scripts.includes("unsafe-inline") && csp.includes("frame-ancestors 'none'") && res.headers.get("x-content-type-options") === "nosniff";
  if (!pass) failures++;
  console.log(`${pass ? "PASS" : "FAIL"}  ${res.status}  CSP and headers on ${page}`);
}

console.log(failures === 0 ? "security probe: all checks passed" : `security probe: ${failures} check(s) FAILED`);
process.exit(failures === 0 ? 0 : 1);
