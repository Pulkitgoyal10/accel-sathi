import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { checkRateLimit, rateLimitResponse, getClientIp, type RateLimitCategory } from "./ratelimit";
import { logSafe } from "./logSafe";

export const MAX_BODY_BYTES = 10 * 1024; // 10 KB limit

export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  "Content-Type": "application/json",
};

/**
 * Validates request size, content-type, rate limiting, and Zod input schema.
 */
export async function validateRequest<T>(
  request: NextRequest,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  schema: z.ZodType<T, any>,
  rateLimitCategory: RateLimitCategory = "writes",
  maxBytes: number = MAX_BODY_BYTES
): Promise<{ ok: true; data: T; clientIp: string; traceId: string } | { ok: false; response: NextResponse }> {
  const clientIp = getClientIp(request);
  // One random ID per request. It links a response to its decision log line; it identifies no one.
  const traceId = crypto.randomUUID();

  // 1. Check Rate Limit
  const rl = await checkRateLimit(clientIp, rateLimitCategory);
  if (!rl.success) {
    logSafe.warn(`Rate limit triggered for category: ${rateLimitCategory}`);
    return { ok: false, response: rateLimitResponse(rl) };
  }

  // 2. Enforce JSON Content-Type for mutation methods
  const method = request.method?.toUpperCase() || "GET";
  if (["POST", "PUT", "PATCH"].includes(method)) {
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return {
        ok: false,
        response: NextResponse.json(
          { ok: false, code: "UNSUPPORTED_MEDIA_TYPE", message: "Content-Type must be application/json." },
          { status: 415, headers: NO_STORE_HEADERS }
        ),
      };
    }
  }

  // 3. Check Content-Length header if present
  const contentLength = request.headers.get("content-length");
  if (contentLength && parseInt(contentLength, 10) > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, code: "PAYLOAD_TOO_LARGE", message: "Request body exceeds 10 KB limit." },
        { status: 413, headers: NO_STORE_HEADERS }
      ),
    };
  }

  // 4. Read body text and enforce 10 KB limit
  let text = "";
  try {
    text = await request.text();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, code: "INVALID_REQUEST", message: "Could not read request body." },
        { status: 400, headers: NO_STORE_HEADERS }
      ),
    };
  }

  if (Buffer.byteLength(text, "utf8") > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, code: "PAYLOAD_TOO_LARGE", message: "Request body exceeds 10 KB limit." },
        { status: 413, headers: NO_STORE_HEADERS }
      ),
    };
  }

  // 5. Parse JSON
  let rawJson: unknown;
  try {
    rawJson = JSON.parse(text || "{}");
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, code: "INVALID_JSON", message: "Request body must be valid JSON." },
        { status: 400, headers: NO_STORE_HEADERS }
      ),
    };
  }

  // 6. Zod Validate
  const parseResult = schema.safeParse(rawJson);
  if (!parseResult.success) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          code: "VALIDATION_FAILED",
          message: "Input validation failed.",
          errors: parseResult.error.issues.map((e) => ({
            path: e.path.join("."),
            message: e.message,
          })),
        },
        { status: 400, headers: NO_STORE_HEADERS }
      ),
    };
  }

  return { ok: true, data: parseResult.data as T, clientIp, traceId };
}

/**
 * Standard JSON response helper with no-store headers.
 */
export function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      ...NO_STORE_HEADERS,
      ...extraHeaders,
    },
  });
}
