import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { ANALYTICS_ASKED_COOKIE } from "@/lib/analyticsCookie";
import { Inter, Noto_Sans_Devanagari, Noto_Sans_Gurmukhi } from "next/font/google";
import "./globals.css";
import { LocaleProvider } from "@/context/LocaleContext";
import { AppShell } from "@/components/AppShell";
import { CartProvider } from "@/components/cart/CartProvider";

// Self-hosted via next/font — no external font requests
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-noto-devanagari",
  display: "swap",
  weight: ["400", "500", "600", "700"],
  preload: false, // fetched only when Hindi text is on screen
});

const notoGurmukhi = Noto_Sans_Gurmukhi({
  subsets: ["gurmukhi"],
  variable: "--font-noto-gurmukhi",
  display: "swap",
  weight: ["400", "500", "600", "700"],
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://accel-sathi.vercel.app"),
  title: {
    default: "Accel Sathi — Business Telecom, One Sitting",
    template: "%s · Accel Sathi",
  },
  description:
    "Mobile-first journey for Indian small businesses: find a bundle, see one price, complete KYC and track installation. Hackathon demo with synthetic data.",
  robots: { index: false, follow: false }, // demo — do not index
  applicationName: "Accel Sathi",
  appleWebApp: {
    capable: true,
    title: "Accel Sathi",
    statusBarStyle: "default",
  },
  openGraph: {
    title: "Accel Sathi — Business Telecom, One Sitting",
    description:
      "Mobile-first, GSTIN-optional digital journey for Indian small businesses. One transparent price, instant Smart KYC, zero hidden charges.",
    siteName: "Accel Sathi",
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Accel Sathi — Business Telecom, One Sitting",
    description: "Mobile-first, GSTIN-optional digital journey for Indian small businesses.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // safe-area on notched phones
  themeColor: "#E4002B",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const headersList = await headers();
  const _nonce = headersList.get("x-nonce") ?? undefined;
  const asked = (await cookies()).has(ANALYTICS_ASKED_COOKIE);

  return (
    <html
      lang="en"
      // A visitor who has answered the analytics question never sees it in the first paint.
      data-analytics-answered={asked ? "1" : undefined}
      className={`${inter.variable} ${notoDevanagari.variable} ${notoGurmukhi.variable}`}
    >
      <body>
        <LocaleProvider>
          <CartProvider>
            <AppShell>{children}</AppShell>
          </CartProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
