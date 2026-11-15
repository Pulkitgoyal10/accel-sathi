import "server-only";
import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const VALID_APPLICANTS = new Set([
  "K01", "K02", "K03", "K04", "K05", "K06",
  "K07", "K08", "K09", "K10", "K11", "K12"
]);

const VALID_DOC_TYPES = new Set([
  "gst_certificate",
  "udyam_certificate",
  "signatory_id",
  "address_proof"
]);

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; doc: string }> }
) {
  const { id, doc } = await params;
  const cleanId = id.toUpperCase();
  const cleanDoc = doc.replace(/\.png$/i, "").toLowerCase();

  if (!VALID_APPLICANTS.has(cleanId) || !VALID_DOC_TYPES.has(cleanDoc)) {
    return new NextResponse("Not Found", { status: 404 });
  }

  const filename = `${cleanId}_${cleanDoc}.png`;
  const specimensDir = path.join(process.cwd(), "src", "server", "specimens");
  const filePath = path.join(specimensDir, filename);

  // Security guard: path traversal
  const relative = path.relative(specimensDir, filePath);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  if (!fs.existsSync(filePath)) {
    return new NextResponse("Not Found", { status: 404 });
  }

  try {
    const fileBuffer = fs.readFileSync(filePath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch {
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
