import "server-only";
import type { KycEvaluationResult } from "@/domain/kyc";
import { logSafe } from "../logSafe";
import { signedInAccount } from "../orders/account";
import { notify } from "./notify";

/**
 * "KYC needs attention", with the rules' own fix-it reason. Only for a signed-in visitor who agreed
 * to notifications (checked in notify). The check itself never depends on this.
 */
export async function notifyKycAttention(headers: Headers, applicantId: string, result: KycEvaluationResult, now = new Date()) {
  if (result.overallStatus === "Verified") return;
  try {
    const account = await signedInAccount(headers);
    if (!account) return;
    // Only "Human review" waits for a person; every other result asks the visitor to fix something.
    const kind = result.overallStatus === "Human review" ? "kyc_needs_review" : "kyc_failed";
    // The templates add their own full stop.
    const plain = (text: string | undefined) => (text ?? "").replace(/[.।\s]+$/, "");
    const reason = result.summaryReason;
    await notify(account.db, {
      id: `ntf_kyc_${now.toISOString().slice(0, 10)}_${applicantId}_${account.userId}`,
      userId: account.userId,
      kind,
      vars: { reason_en: plain(reason.en), reason_hi: plain(reason.hi), reason_pa: plain(reason.pa) },
      link: "/journey",
      now,
    });
  } catch (error) {
    logSafe.error("Writing a KYC notification failed", error);
  }
}
