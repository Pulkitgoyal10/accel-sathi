import { VerifyResponseSchema, type VerifyResponse } from "./verifyContract";

export { verifyPath, tokenFromHash, type VerifyResponse } from "./verifyContract";

export type VerifyCallResult =
  | { ok: true; status: number; result: VerifyResponse }
  | { ok: false; status: number; code: string };

/**
 * The one browser call to POST /api/verify (R5). The /verify page uses it and R7's
 * "Try to break it" panel reuses it. The response is checked against the same strict
 * schema the server uses; anything else is reported as an error, never shown as genuine.
 */
export async function verifyToken(token: string, init?: { signal?: AbortSignal }): Promise<VerifyCallResult> {
  let res: Response;
  try {
    res = await fetch("/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: token.trim() }),
      cache: "no-store",
      signal: init?.signal,
    });
  } catch {
    return { ok: false, status: 0, code: "NETWORK_ERROR" };
  }
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    // fall through: not JSON
  }
  if (res.ok) {
    const parsed = VerifyResponseSchema.safeParse(json);
    if (parsed.success) return { ok: true, status: res.status, result: parsed.data };
    return { ok: false, status: res.status, code: "BAD_RESPONSE" };
  }
  const code = (json as { code?: unknown } | null)?.code;
  return { ok: false, status: res.status, code: typeof code === "string" ? code : "HTTP_ERROR" };
}
