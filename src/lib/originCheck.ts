/**
 * CSRF defence for the middleware. Pure, so it can be tested without a server.
 * - Any request that names an Origin other than this host is refused.
 * - A mutating request with no Origin is refused if it is marked cross-site, or if it carries a
 *   cookie (browsers always send Origin there). Cookie-less scripts have no session to abuse.
 */
const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export type OriginVerdict = "ok" | "cross_origin" | "invalid_origin";

export function checkOrigin(method: string, headers: Headers): OriginVerdict {
  const origin = headers.get("origin");
  if (origin) {
    let originHost: string;
    try {
      originHost = new URL(origin).host;
    } catch {
      return "invalid_origin";
    }
    return originHost === headers.get("host") ? "ok" : "cross_origin";
  }
  if (!MUTATING.has(method.toUpperCase())) return "ok";
  const site = headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return "cross_origin";
  return headers.get("cookie") ? "cross_origin" : "ok";
}
