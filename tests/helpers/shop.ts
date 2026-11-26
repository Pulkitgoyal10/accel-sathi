/** Server tests: a browser with a cookie jar, talking to the real route handlers over PGlite. */
import { expect, vi } from "vitest";
import { NextRequest } from "next/server";
import { createTestDb, TEST_PII_KEY } from "./pg";
import { createAuth, _setAuthForTests, type Auth } from "../../src/server/auth/auth";
import { POST as sendPost } from "../../src/app/api/account/otp/send/route";
import { POST as verifyPost } from "../../src/app/api/account/otp/verify/route";
import { POST as cartPost } from "../../src/app/api/cart/route";

export const ORIGIN = "http://localhost:3000";
export type Json = Record<string, unknown>;
type Handler = (r: NextRequest) => Promise<Response>;

export async function startShop() {
  vi.stubEnv("PII_ENC_KEY", TEST_PII_KEY.toString("base64"));
  vi.stubEnv("OTP_MODE", "demo");
  for (const level of ["log", "warn", "error", "info"] as const) vi.spyOn(console, level).mockImplementation(() => undefined);
  const ctx = await createTestDb();
  const auth: Auth = createAuth({
    db: ctx.db as never,
    secret: "test-secret-test-secret-test-secret-123",
    baseURL: ORIGIN,
    secureCookies: false,
    mode: () => "demo",
    piiKey: TEST_PII_KEY,
  });
  _setAuthForTests(auth, ctx.db as never);
  return {
    ...ctx,
    auth,
    async stop() {
      _setAuthForTests(undefined, undefined);
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      await ctx.close();
    },
  };
}

let ipCounter = 0;
let people = 0;

export class Browser {
  jar = new Map<string, string>();
  private ip = `10.60.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;
  constructor(private auth: Auth) {}

  headers(extra: Record<string, string> = {}): Record<string, string> {
    const h: Record<string, string> = { origin: ORIGIN, host: "localhost:3000", "content-type": "application/json", "x-forwarded-for": this.ip, ...extra };
    if (this.jar.size) h.cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ");
    return h;
  }

  async raw(handler: (r: NextRequest) => Promise<Response>, path: string, init: { method?: string; body?: string; headers?: Record<string, string> } = {}) {
    const res = await handler(new NextRequest(`${ORIGIN}${path}`, { method: init.method ?? "POST", headers: this.headers(init.headers), body: init.body }));
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      const value = pair.slice(i + 1);
      if (value && !/max-age=0/i.test(c)) this.jar.set(pair.slice(0, i), value);
      else this.jar.delete(pair.slice(0, i));
    }
    return res;
  }

  async call(handler: Handler, path: string, body: unknown, headers?: Record<string, string>) {
    const res = await this.raw(handler, path, { body: JSON.stringify(body), headers });
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : {}) as Json, headers: res.headers };
  }

  async signIn(email = `shopper-${++people}@example.test`) {
    const sent = await this.call(sendPost, "/api/account/otp/send", { channel: "email", contact: email, consent: true });
    const res = await this.call(verifyPost, "/api/account/otp/verify", { channel: "email", contact: email, code: sent.body.demoCode, consent: true, language: "en" });
    expect(res.status).toBe(200);
    return String((await this.auth.api.getSession({ headers: new Headers(this.headers()) }))!.user.id);
  }

  async addToCart(...productIds: string[]) {
    for (const productId of productIds) expect((await this.call(cartPost, "/api/cart", { op: "add", productId })).status).toBe(200);
  }
}
