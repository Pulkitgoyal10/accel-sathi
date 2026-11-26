import { NextResponse, type NextRequest } from "next/server";
import { checkOrigin } from "@/lib/originCheck";

export function middleware(request: NextRequest) {
  // 1. Origin check: every API request, and every mutating request on any route (CSRF).
  const isApi = request.nextUrl.pathname.startsWith("/api/");
  const mutating = !["GET", "HEAD", "OPTIONS"].includes(request.method);
  if (isApi || mutating) {
    const verdict = checkOrigin(request.method, request.headers);
    if (verdict !== "ok") {
      const body =
        verdict === "cross_origin"
          ? { ok: false, code: "CORS_FORBIDDEN", message: "Cross-origin requests are not allowed." }
          : { ok: false, code: "INVALID_ORIGIN", message: "Invalid Origin header." };
      return new NextResponse(JSON.stringify(body), {
        status: verdict === "cross_origin" ? 403 : 400,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store, no-cache, must-revalidate" },
      });
    }
  }

  // 2. Cryptographic Nonce Generation for CSP
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");

  // Strict CSP: Zero third-party origins, Nonces for scripts, no unsafe-inline for scripts
  const cspHeader = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "worker-src 'self'", // the notification service worker (public/sw.js)
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", cspHeader);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set("Content-Security-Policy", cspHeader);
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(self), geolocation=(), payment=(), usb=(), screen-wake-lock=()"
  );

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except static files and images
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
