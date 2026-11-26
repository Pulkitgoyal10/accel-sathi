import type { Metadata } from "next";
import { AccountView } from "@/components/account/AccountView";

export const metadata: Metadata = { title: "Your account · Accel Sathi", robots: { index: false, follow: false } };

/** Sign-in required. The data is fetched by the browser from routes that check the session. */
export default function AccountPage() {
  return <AccountView />;
}
