import { NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/server/routeHandler";

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      status: "healthy",
      version: "0.1.0",
      demoMode: true,
    },
    {
      status: 200,
      headers: NO_STORE_HEADERS,
    }
  );
}
