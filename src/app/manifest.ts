import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Accel Sathi",
    short_name: "Accel Sathi",
    description:
      "Mobile-first, GSTIN-optional digital telecom bundle journey for Indian small businesses (Airtel SYNC | YTL Hackathon 2026)",
    start_url: "/",
    display: "standalone",
    background_color: "#F4F5F8",
    theme_color: "#E4002B",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/apple-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
