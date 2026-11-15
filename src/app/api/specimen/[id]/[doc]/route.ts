import "server-only";

import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { checkRateLimit, rateLimitResponse, getClientIp } from "@/server/ratelimit";

const VALID_APPLICANTS = new Set([
  "K01", "K02", "K03", "K04", "K05", "K06",
  "K07", "K08", "K09", "K10", "K11", "K12",
]);

const VALID_DOC_TYPES = new Set([
  "gst_certificate",
  "udyam_certificate",
  "signatory_id",
  "address_proof",
]);

/**
 * Fully decodes multi-level URL encoding to catch double or triple encoded path traversal attacks.
 */
function fullyDecode(str: string): string {
  let prev = str;
  let curr = str;
  for (let i = 0; i < 4; i++) {
    try {
      curr = decodeURIComponent(prev);
      if (curr === prev) break;
      prev = curr;
    } catch {
      break;
    }
  }
  return curr;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; doc: string }> }
) {
  // Rate limiting check
  const ip = getClientIp(req);
  const rateLimit = await checkRateLimit(ip, "lookups");
  if (!rateLimit.success) {
    return rateLimitResponse(rateLimit);
  }

  const { id, doc } = await params;

  // Defensive decode to catch encoded/double-encoded traversal attempts
  const decodedId = fullyDecode(id || "");
  const decodedDoc = fullyDecode(doc || "");

  // Path traversal & injection guard
  const traversalCheck = /[\/\\\.%0]/;
  if (
    traversalCheck.test(decodedId.replace(/^K\d{2}$/i, "")) ||
    traversalCheck.test(decodedDoc.replace(/\.png$/i, ""))
  ) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" },
    });
  }

  const cleanId = decodedId.toUpperCase();
  const cleanDoc = decodedDoc.replace(/\.png$/i, "").toLowerCase();

  // Strict whitelist check: Only K01 to K12 and 4 document types
  if (!VALID_APPLICANTS.has(cleanId) || !VALID_DOC_TYPES.has(cleanDoc)) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" },
    });
  }

  const filename = `${cleanId}_${cleanDoc}.png`;
  const specimensDir = path.resolve(process.cwd(), "src/server/specimens");
  const filePath = path.resolve(specimensDir, filename);

  // Security guard: verify absolute path is strictly within specimens directory
  if (!filePath.startsWith(specimensDir + path.sep)) {
    return new NextResponse("Forbidden", {
      status: 403,
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
    });
  }

  if (!fs.existsSync(filePath)) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" },
    });
  }

  try {
    const fileBuffer = fs.readFileSync(filePath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Internal Server Error", {
      status: 500,
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
    });
  }
}
