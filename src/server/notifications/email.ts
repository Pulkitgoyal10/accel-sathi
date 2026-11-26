import "server-only";
import { logSafe } from "../logSafe";

/** Resend, only when RESEND_API_KEY is set. Without it, email is skipped silently. Never throws. */
export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ from: process.env.RESEND_FROM || "Accel Sathi <onboarding@resend.dev>", to: [to], subject, text }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) logSafe.warn("Email was not accepted", { status: res.status });
    return res.ok;
  } catch (error) {
    logSafe.warn("Email failed", { reason: error instanceof Error ? error.name : "unknown" });
    return false;
  }
}
