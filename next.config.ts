import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  outputFileTracingIncludes: {
    "/**": [
      "./src/server/data/**",
      "./src/server/specimens/**",
    ],
  },
  outputFileTracingExcludes: {
    "/**": [
      "./data/raw/**",
      "./source/**",
      "./smb_leads.csv",
    ],
  },
};

export default nextConfig;
