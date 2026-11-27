// @vitest-environment node
/** V12: hostile uploads to /api/kyc/extract. Nothing hostile reaches the reader. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { Browser, ORIGIN, startShop } from "../../helpers/shop";
import { POST } from "../../../src/app/api/kyc/extract/route";
import { _setDocReaderForTests } from "../../../src/server/kyc/reader";
import { signConsentToken } from "../../../src/server/tokens";
import { _resetMemoryRateLimits } from "../../../src/server/ratelimit";
import { MAX_DOC_BYTES } from "../../../src/lib/kycExtractContract";

let shop: Awaited<ReturnType<typeof startShop>>;
let token: string;
const reader = vi.fn(async () => ({ fields: {}, model: "test" }));

beforeAll(async () => {
  shop = await startShop();
  token = await signConsentToken(["advisor", "kyc", "order_tracking"]);
  _setDocReaderForTests(reader);
}, 60_000);
afterAll(async () => {
  _setDocReaderForTests(undefined);
  await shop.stop();
});
beforeEach(() => {
  _resetMemoryRateLimits();
  reader.mockClear();
});

async function upload(bytes: Uint8Array, type: string) {
  const form = new FormData();
  form.set("consentToken", token);
  form.set("docType", "gst_certificate");
  form.set("file", new File([new Uint8Array(bytes)], "doc.bin", { type }));
  const headers = new Browser(shop.auth).headers();
  delete headers["content-type"];
  return POST(new NextRequest(`${ORIGIN}/api/kyc/extract`, { method: "POST", headers, body: form }));
}

const text = (s: string) => new TextEncoder().encode(s);
const svg = text('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

describe("V12: upload attacks", () => {
  it("refuses an SVG with script, declared as SVG or disguised as an allowed type", async () => {
    for (const type of ["image/svg+xml", "image/png", "image/jpeg", "image/webp", "application/pdf"]) {
      expect((await upload(svg, type)).status, type).toBe(415);
    }
    expect(reader).not.toHaveBeenCalled();
  });

  it("refuses an oversized PDF", async () => {
    const huge = new Uint8Array(MAX_DOC_BYTES + 100_000);
    huge.set(text("%PDF-1.7"));
    expect((await upload(huge, "application/pdf")).status).toBe(413);
    expect(reader).not.toHaveBeenCalled();
  });

  it("stops reading a streamed body with no Content-Length once it passes the limit", async () => {
    const chunk = new Uint8Array(256 * 1024).fill(65);
    let pulled = 0;
    // 64 MB if it were read to the end.
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (pulled >= 256) return controller.close();
        pulled++;
        controller.enqueue(chunk);
      },
    });
    const headers = { ...new Browser(shop.auth).headers(), "content-type": "multipart/form-data; boundary=x" };
    const res = await POST(new NextRequest(`${ORIGIN}/api/kyc/extract`, { method: "POST", headers, body, duplex: "half" } as never));
    expect(res.status).toBe(413);
    expect(pulled * chunk.length).toBeLessThan(MAX_DOC_BYTES + 2 * 1024 * 1024);
  });
});
