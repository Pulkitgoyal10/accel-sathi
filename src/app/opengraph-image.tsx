import { ImageResponse } from "next/og";

export const alt = "Accel Sathi — Business Telecom, One Sitting";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default async function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(135deg, #0F1A2E 0%, #1A2744 60%, #9B001D 100%)",
          padding: "60px 80px",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: "#E4002B",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 28,
              fontWeight: 900,
              color: "white",
            }}
          >
            AS
          </div>
          <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: -0.5 }}>
            Accel Sathi
          </div>
          <div
            style={{
              marginLeft: 20,
              padding: "6px 16px",
              borderRadius: 20,
              background: "rgba(255, 255, 255, 0.15)",
              fontSize: 14,
              fontWeight: 600,
              color: "#FDECEF",
            }}
          >
            Airtel SYNC · YTL Hackathon 2026
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            style={{
              fontSize: 54,
              fontWeight: 900,
              lineHeight: 1.15,
              maxWidth: 960,
              letterSpacing: -1,
            }}
          >
            Business Telecom, One Sitting.
          </div>
          <div
            style={{
              fontSize: 24,
              color: "#E3E6EC",
              maxWidth: 880,
              lineHeight: 1.4,
            }}
          >
            A mobile-first, Hindi-first, GSTIN-optional digital journey for Indian small businesses. One transparent price, instant Smart KYC, zero hidden charges.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255, 255, 255, 0.2)",
            paddingTop: 24,
            fontSize: 18,
            color: "#E3E6EC",
          }}
        >
          <div style={{ display: "flex", gap: 32 }}>
            <span>• GSTIN-Optional (15/25 Products)</span>
            <span>• DPDP 2023 Zero-Storage</span>
            <span>• Explain, Decide, Forget</span>
          </div>
          <div style={{ color: "#E4002B", fontWeight: 700 }}>
            Track A: Project Udyam Digital
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
