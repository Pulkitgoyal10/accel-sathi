import type { Metadata } from "next";
import { PrivacyCenter } from "@/components/account/PrivacyCenter";

export const metadata: Metadata = { title: "Privacy Center · Accel Sathi", robots: { index: false, follow: false } };

export default function PrivacyPage() {
  return <PrivacyCenter />;
}
