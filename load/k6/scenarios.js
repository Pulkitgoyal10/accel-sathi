// V11 load test. Run through scripts/loadtest.mjs, which sets BASE_URL and LOADTEST_TOKEN.
// Mix per iteration: browse 60%, quote 25%, checkout + mock pay 10%, Ask Sathi (mocked model) 5%.
import http from "k6/http";
import crypto from "k6/crypto";
import { check, sleep } from "k6";
import { Rate } from "k6/metrics";

const BASE = __ENV.BASE_URL || "http://localhost:3000";
const TOKEN = __ENV.LOADTEST_TOKEN || "";
const STAGE = __ENV.STAGE || "2m";
const failed = new Rate("journey_errors");

export const options = {
  noCookiesReset: true,
  stages: __ENV.SMOKE
    ? [{ duration: "30s", target: 3 }]
    : [
        { duration: "10s", target: 10 },
        { duration: STAGE, target: 10 },
        { duration: "10s", target: 50 },
        { duration: STAGE, target: 50 },
        { duration: "10s", target: 100 },
        { duration: STAGE, target: 100 },
      ],
  thresholds: {
    "http_req_duration{kind:page}": ["p(95)<800"],
    "http_req_duration{kind:quote}": ["p(95)<1200"],
    "http_req_duration{kind:checkout}": ["p(95)<1200"],
    "http_req_duration{kind:agent}": ["p(95)<3000"],
    http_req_failed: ["rate<0.01"],
    journey_errors: ["rate<0.01"],
  },
  summaryTrendStats: ["avg", "med", "p(90)", "p(95)", "p(99)", "max"],
};

const PRODUCTS = ["P01", "P02", "P04", "P07", "P09", "P12", "P15", "P18", "P21", "P24"];
const PROFILES = [
  { cityTier: 1, employeeCount: 3, numSites: 1, hasGstin: false, gstinStatus: null, segment: "micro" },
  { cityTier: 2, employeeCount: 12, numSites: 1, hasGstin: true, gstinStatus: "Active", segment: "prof" },
  { cityTier: 1, employeeCount: 40, numSites: 3, hasGstin: true, gstinStatus: "Active", segment: "multi" },
  { cityTier: 2, employeeCount: 80, numSites: 2, hasGstin: true, gstinStatus: "Active", segment: "mfg" },
];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function params(kind, name, extra) {
  const headers = Object.assign({ "x-loadtest-token": TOKEN, Origin: BASE }, extra || {});
  return { headers, tags: { kind, name } };
}
function ok(res, label, test) {
  const passed = check(res, { [label]: (r) => r.status === 200 && (!test || test(r)) });
  failed.add(!passed);
  if (!passed && __ENV.SMOKE) console.log(`${label}: ${res.status} ${String(res.body).slice(0, 200)}`);
  return passed;
}
const get = (path, name) => ok(http.get(BASE + path, params("page", name)), `${name} 200`);
const post = (path, body, kind, extra) =>
  http.post(
    BASE + path,
    JSON.stringify(body),
    params(kind, path.replace(/pi_mock_[^/]+/, "[intent]"), Object.assign({ "Content-Type": "application/json" }, extra || {}))
  );

function browse() {
  get("/", "/");
  sleep(1);
  get("/products", "/products");
  sleep(1);
  get(`/products/${pick(PRODUCTS)}`, "/products/[id]");
}

function quote() {
  const res = post("/api/quote", { profile: pick(PROFILES), needs: { productIds: [pick(["P01", "P02", "P04"])] } }, "quote");
  ok(res, "quote ok", (r) => r.json("ok") === true);
}

let signedIn = false; // per virtual user
function signIn() {
  const contact = `loadtest-${__VU}@load.test`;
  const sent = post("/api/account/otp/send", { channel: "email", contact, consent: true }, "checkout");
  if (!ok(sent, "code sent", (r) => !!r.json("demoCode"))) return false;
  const res = post(
    "/api/account/otp/verify",
    { channel: "email", contact, code: sent.json("demoCode"), consent: true, language: "en" },
    "checkout"
  );
  return ok(res, "signed in");
}

const uuid = () => {
  const h = crypto.md5(`${__VU}-${__ITER}-${Date.now()}-${Math.random()}`, "hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20)}`;
};

function checkout() {
  if (!signedIn) signedIn = signIn();
  if (!signedIn) return;
  const profile = PROFILES[1];
  if (!ok(post("/api/cart", { op: "add", productId: "P01", profile }, "checkout"), "cart add")) return;
  const review = post("/api/checkout/review", { profile }, "checkout");
  if (!ok(review, "review", (r) => !!r.json("quoteToken"))) return;
  const consent = post(
    "/api/consent",
    {
      purposes: ["advisor", "kyc", "order_tracking"],
      checkboxes: { advisor: true, kyc: true, order_tracking: true },
      language: "en",
    },
    "checkout"
  );
  if (!ok(consent, "consent")) return;
  const order = post(
    "/api/order",
    {
      consentToken: consent.json("consentToken"),
      quoteToken: review.json("quoteToken"),
      paymentMethod: "upi_qr",
      install: { city: "Ludhiana", area: "Main Market" },
    },
    "checkout",
    { "Idempotency-Key": uuid() }
  );
  if (!ok(order, "order stored", (r) => r.json("stored") === true && !!r.json("payUrl"))) return;
  const intent = String(order.json("payUrl")).split("/").pop().split("?")[0];
  ok(post(`/api/payments/intent/${intent}`, { outcome: "success", method: "upi_qr", billing: "monthly" }, "checkout"), "paid");
}

function agent() {
  const res = post("/api/agent", { messages: [{ role: "user", content: "What does product P01 cost?" }], lang: "en" }, "agent");
  ok(res, "agent ok", (r) => r.json("ok") === true);
}

export default function journey() {
  // In the smoke run every virtual user also walks each path once.
  if (__ENV.SMOKE && __ITER === 0) {
    browse();
    quote();
    checkout();
    agent();
    return;
  }
  const roll = Math.random();
  if (roll < 0.6) browse();
  else if (roll < 0.85) quote();
  else if (roll < 0.95) checkout();
  else agent();
  sleep(1 + Math.random());
}
